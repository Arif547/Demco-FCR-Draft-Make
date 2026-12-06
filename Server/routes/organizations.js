// routes/organizations.js - Organization & Team management routes
const express = require('express');
const router = express.Router();
const { body, param } = require('express-validator');
const { handleValidation } = require('../middleware/validate');
const { verifyToken } = require('../middleware/auth');
const User = require('../models/User');
const Organization = require('../models/Organization');
const { formatTemplate } = require('../utils/fcrTemplates');
const { companyRules, pickCompany, formatCompany } = require('../utils/company');
const { accessOfOrgOwner } = require('../config/plans');
const { cleanPorcelainTexts, formatPorcelainTexts } = require('../utils/porcelain');

// All org routes require authentication
router.use(verifyToken);

/**
 * Helper: Get the MongoDB user from Firebase UID
 */
async function getMongoUser(firebaseUid) {
    const user = await User.findOne({ firebaseUid });
    if (!user) throw new Error('User not found in database');
    return user;
}

/**
 * Route guard: the team's plan (its owner's) must include a feature an admin can switch off.
 */
const needsFeature = (feature, what) => async (req, res, next) => {
    try {
        const user = await getMongoUser(req.user.uid);
        const org = user.organizationId ? await Organization.findById(user.organizationId).select('ownerId') : null;
        if (!org) return res.status(404).json({ error: 'Organization not found' });
        const access = await accessOfOrgOwner(org.ownerId);
        if (!access.features[feature]) {
            return res.status(403).json({
                error: 'Not in your plan',
                message: `${what} aren’t included in the ${access.planName} plan. Upgrade your plan to use them.`,
                upgradeRequired: true,
            });
        }
        next();
    } catch (error) {
        console.error('Plan feature check failed:', error);
        res.status(500).json({ error: 'Failed to check your plan' });
    }
};

/**
 * GET /api/organizations/mine
 * Get the current user's organization with members
 */
router.get('/mine', async (req, res) => {
    try {
        const user = await getMongoUser(req.user.uid);

        if (!user.organizationId) {
            return res.status(404).json({ error: 'No organization found' });
        }

        const org = await Organization.findById(user.organizationId)
            .populate('members.userId', 'name email avatar plan lastLoginAt')
            .populate('ownerId', 'name email avatar');

        if (!org) {
            return res.status(404).json({ error: 'Organization not found' });
        }

        const teamAccess = await accessOfOrgOwner(org.ownerId._id || org.ownerId);

        res.json({
            organization: {
                id: org._id,
                name: org.name,
                memberCount: org.members.length,
                maxMembers: teamAccess.maxMembers,
                canAddMember: org.members.length < teamAccess.maxMembers,
                planName: teamAccess.planName,
                members: org.members.map(m => ({
                    id: m.userId._id,
                    name: m.userId.name,
                    email: m.userId.email,
                    avatar: m.userId.avatar,
                    role: m.role,
                    joinedAt: m.joinedAt,
                    isCurrentUser: m.userId._id.toString() === user._id.toString(),
                })),
                pendingInvites: org.pendingInvites.filter(inv => inv.expiresAt > new Date()),
                createdAt: org.createdAt,
            },
        });
    } catch (error) {
        console.error('Error fetching organization:', error);
        res.status(500).json({ error: 'Failed to fetch organization' });
    }
});

/**
 * PUT /api/organizations/mine
 * Update organization name
 */
router.put('/mine',
    [
        body('name').notEmpty().trim().isLength({ min: 1, max: 100 })
            .withMessage('Organization name is required (max 100 chars)'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const org = await Organization.findById(user.organizationId);

            if (!org) {
                return res.status(404).json({ error: 'Organization not found' });
            }

            // Only owner can rename
            if (!org.isOwner(user._id)) {
                return res.status(403).json({ error: 'Only the owner can rename the organization' });
            }

            org.name = req.body.name.trim();
            await org.save();

            res.json({ message: 'Organization updated', name: org.name });
        } catch (error) {
            console.error('Error updating organization:', error);
            res.status(500).json({ error: 'Failed to update organization' });
        }
    }
);

/**
 * PUT /api/organizations/company
 * The team's company details: { legalName, address, phone, email, website, contactPerson,
 * ercNumber, binNumber, tinNumber, logo }. Only the team owner can change them.
 * Returns { company }.
 */
router.put('/company', companyRules, handleValidation, needsFeature('companyDetails', 'Company details'), async (req, res) => {
    try {
        const user = await getMongoUser(req.user.uid);
        const org = await Organization.findById(user.organizationId);
        if (!org) return res.status(404).json({ error: 'Organization not found' });
        if (!org.isOwner(user._id)) {
            return res.status(403).json({ error: 'Only the team owner can change the company details' });
        }

        org.company = { ...pickCompany(req.body), updatedAt: new Date(), updatedBy: user.name || user.email };
        await org.save();
        res.json({ message: 'Company details saved', company: formatCompany(org.company) });
    } catch (error) {
        console.error('Error saving company details:', error);
        res.status(500).json({ error: 'Failed to save company details' });
    }
});

/**
 * PUT /api/organizations/format
 * Update the team's FCR text format (template, date format, serial padding).
 * Any member can edit it; the team shares one format.
 */
const DATE_FORMATS = ['DD-MM-YYYY', 'DD/MM/YYYY', 'DD.MM.YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD MMM YYYY'];

router.put('/format',
    [
        body('template').optional({ nullable: true }).isString().isLength({ max: 4000 })
            .withMessage('Template must be text (max 4000 characters)'),
        body('dateFormat').optional().isIn(DATE_FORMATS)
            .withMessage(`Date format must be one of: ${DATE_FORMATS.join(', ')}`),
        body('serialPadding').optional().isInt({ min: 0, max: 10 })
            .withMessage('Serial padding must be a number from 0 to 10').toInt(),
    ],
    handleValidation,
    needsFeature('customFormats', 'Custom FCR formats'),
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const org = await Organization.findById(user.organizationId);

            if (!org) {
                return res.status(404).json({ error: 'Organization not found' });
            }

            const { template, dateFormat, serialPadding } = req.body;
            const current = org.fcrFormat || {};
            org.fcrFormat = {
                // null or blank template = back to the built-in default
                template: template === undefined ? current.template : (template && template.trim() ? template : null),
                dateFormat: dateFormat ?? current.dateFormat ?? 'DD-MM-YYYY',
                serialPadding: serialPadding ?? current.serialPadding ?? 6,
                updatedAt: new Date(),
            };
            await org.save();

            res.json({ message: 'FCR format saved', fcrFormat: org.fcrFormat });
        } catch (error) {
            console.error('Error updating FCR format:', error);
            res.status(500).json({ error: 'Failed to save FCR format' });
        }
    }
);

/**
 * Named FCR templates (e.g. "US buyer", "EU buyer"), shared by the team.
 * The Standard format stays in fcrFormat (PUT /format above).
 *   POST   /api/organizations/templates               create
 *   PUT    /api/organizations/templates/:templateId   edit (name and/or format)
 *   DELETE /api/organizations/templates/:templateId   delete
 * Each returns the full list so the client can refresh in one step.
 */
const MAX_TEMPLATES = 20;
const RESERVED_TEMPLATE_NAMES = ['standard', 'default'];

const templateFieldRules = (nameRequired) => [
    (nameRequired ? body('name') : body('name').optional())
        .isString().trim().isLength({ min: 1, max: 60 })
        .withMessage('Template name is required (max 60 characters)'),
    body('template').optional({ nullable: true }).isString().isLength({ max: 4000 })
        .withMessage('Template must be text (max 4000 characters)'),
    body('dateFormat').optional().isIn(DATE_FORMATS)
        .withMessage(`Date format must be one of: ${DATE_FORMATS.join(', ')}`),
    body('serialPadding').optional().isInt({ min: 0, max: 10 })
        .withMessage('Serial padding must be a number from 0 to 10').toInt(),
];

// Returns an error message, or null when the name can be used
const checkTemplateName = (org, name, exceptId = null) => {
    const lower = name.trim().toLowerCase();
    if (RESERVED_TEMPLATE_NAMES.includes(lower)) return `"${name.trim()}" is reserved. Pick another name.`;
    const taken = org.fcrTemplates.some(
        (t) => t.name.toLowerCase() === lower && t._id.toString() !== exceptId
    );
    return taken ? `A template named "${name.trim()}" already exists` : null;
};

const templateList = (org) => org.fcrTemplates.map(formatTemplate);

const loadUserOrg = async (req, res) => {
    const user = await getMongoUser(req.user.uid);
    const org = user.organizationId ? await Organization.findById(user.organizationId) : null;
    if (!org) {
        res.status(404).json({ error: 'Organization not found' });
        return null;
    }
    return org;
};

router.post('/templates', templateFieldRules(true), handleValidation, needsFeature('customFormats', 'Custom FCR formats'), async (req, res) => {
    try {
        const org = await loadUserOrg(req, res);
        if (!org) return;

        if (org.fcrTemplates.length >= MAX_TEMPLATES) {
            return res.status(403).json({ error: `You can keep up to ${MAX_TEMPLATES} templates. Delete one first.` });
        }
        const nameError = checkTemplateName(org, req.body.name);
        if (nameError) return res.status(409).json({ error: nameError });

        const { name, template, dateFormat, serialPadding } = req.body;
        org.fcrTemplates.push({
            name: name.trim(),
            template: template && template.trim() ? template : null,
            dateFormat: dateFormat || 'DD-MM-YYYY',
            serialPadding: serialPadding ?? 6,
            updatedAt: new Date(),
        });
        await org.save();

        const created = org.fcrTemplates[org.fcrTemplates.length - 1];
        res.status(201).json({ message: 'Template created', template: formatTemplate(created), templates: templateList(org) });
    } catch (error) {
        console.error('Error creating FCR template:', error);
        res.status(500).json({ error: 'Failed to create template' });
    }
});

router.put('/templates/:templateId',
    [param('templateId').isMongoId().withMessage('Invalid template ID'), ...templateFieldRules(false)],
    handleValidation,
    needsFeature('customFormats', 'Custom FCR formats'),
    async (req, res) => {
        try {
            const org = await loadUserOrg(req, res);
            if (!org) return;

            const tpl = org.fcrTemplates.id(req.params.templateId);
            if (!tpl) return res.status(404).json({ error: 'Template not found' });

            const { name, template, dateFormat, serialPadding } = req.body;
            if (name !== undefined) {
                const nameError = checkTemplateName(org, name, tpl._id.toString());
                if (nameError) return res.status(409).json({ error: nameError });
                tpl.name = name.trim();
            }
            if (template !== undefined) tpl.template = template && template.trim() ? template : null;
            if (dateFormat !== undefined) tpl.dateFormat = dateFormat;
            if (serialPadding !== undefined) tpl.serialPadding = serialPadding;
            tpl.updatedAt = new Date();
            await org.save();

            res.json({ message: 'Template saved', template: formatTemplate(tpl), templates: templateList(org) });
        } catch (error) {
            console.error('Error updating FCR template:', error);
            res.status(500).json({ error: 'Failed to save template' });
        }
    }
);

router.delete('/templates/:templateId',
    [param('templateId').isMongoId().withMessage('Invalid template ID')],
    handleValidation,
    async (req, res) => {
        try {
            const org = await loadUserOrg(req, res);
            if (!org) return;

            const tpl = org.fcrTemplates.id(req.params.templateId);
            if (!tpl) return res.status(404).json({ error: 'Template not found' });

            // Projects keep their text and the template's name; they just stop pointing at a live template
            tpl.deleteOne();
            await org.save();

            res.json({ message: 'Template deleted', templates: templateList(org) });
        } catch (error) {
            console.error('Error deleting FCR template:', error);
            res.status(500).json({ error: 'Failed to delete template' });
        }
    }
);

/**
 * PUT /api/organizations/porcelain  { normal, recycled, mixed }
 * The team's own wording for the three porcelain lines. Blank = use the site default. Any member can edit.
 * Returns { porcelainTexts }.
 */
router.put('/porcelain', needsFeature('customFormats', 'Custom porcelain lines'), async (req, res) => {
    try {
        const result = cleanPorcelainTexts(req.body);
        if (result.error) return res.status(400).json({ error: 'Validation Error', details: [{ field: 'porcelain', message: result.error }] });
        const org = await loadUserOrg(req, res);
        if (!org) return;
        org.porcelainTexts = result.texts;
        await org.save();
        res.json({ message: 'Porcelain lines saved', porcelainTexts: formatPorcelainTexts(org.porcelainTexts) });
    } catch (error) {
        console.error('Error saving porcelain lines:', error);
        res.status(500).json({ error: 'Failed to save the porcelain lines' });
    }
});

/**
 * Recycled PO list shared by the team (PO Processor and FCR Draft's {{porcelain}} line).
 *   GET /api/organizations/recycled-pos   → { list, updatedAt, updatedBy }
 *   PUT /api/organizations/recycled-pos   { list: string[] } → same shape
 * Any member can edit it. Numbers are trimmed and repeats (any case) dropped; order is kept.
 */
const MAX_RECYCLED = 10000;

const recycledResponse = (org) => ({
    list: org.recycledPOs?.list || [],
    updatedAt: org.recycledPOs?.updatedAt || null,
    updatedBy: org.recycledPOs?.updatedBy || null,
});

router.get('/recycled-pos', async (req, res) => {
    try {
        const org = await loadUserOrg(req, res);
        if (!org) return;
        res.json(recycledResponse(org));
    } catch (error) {
        console.error('Error reading recycled POs:', error);
        res.status(500).json({ error: 'Failed to load the recycled PO list' });
    }
});

router.put('/recycled-pos',
    [
        body('list').isArray({ max: MAX_RECYCLED }).withMessage(`Send a list of up to ${MAX_RECYCLED} PO numbers`),
        body('list.*').isString().trim().isLength({ max: 60 }).withMessage('A PO number can have at most 60 characters'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const org = user.organizationId ? await Organization.findById(user.organizationId) : null;
            if (!org) return res.status(404).json({ error: 'Organization not found' });

            const seen = new Set();
            const list = [];
            req.body.list.forEach((po) => {
                const value = po.trim();
                const key = value.toUpperCase();
                if (!value || seen.has(key)) return;
                seen.add(key);
                list.push(value);
            });

            org.recycledPOs = { list, updatedAt: new Date(), updatedBy: user.name || user.email || null };
            await org.save();
            res.json(recycledResponse(org));
        } catch (error) {
            console.error('Error saving recycled POs:', error);
            res.status(500).json({ error: 'Failed to save the recycled PO list' });
        }
    }
);

/**
 * POST /api/organizations/invite
 * Invite a member to the organization (max 2 total members)
 */
router.post('/invite',
    [
        body('email').isEmail().normalizeEmail()
            .withMessage('Valid email is required'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const org = await Organization.findById(user.organizationId);

            if (!org) {
                return res.status(404).json({ error: 'Organization not found' });
            }

            // Only owner can invite
            if (!org.isOwner(user._id)) {
                return res.status(403).json({ error: 'Only the owner can invite members' });
            }

            // Check member limit (set by the owner's plan)
            const teamAccess = await accessOfOrgOwner(org.ownerId);
            if (org.members.length >= teamAccess.maxMembers) {
                return res.status(403).json({
                    error: 'Member limit reached',
                    message: `Your team already has ${org.members.length} of ${teamAccess.maxMembers} members allowed on the ${teamAccess.planName} plan.`,
                    upgradeRequired: true,
                });
            }

            const inviteEmail = req.body.email;

            // Check if already a member
            const existingMember = await User.findOne({ email: inviteEmail });
            if (existingMember && org.isMember(existingMember._id)) {
                return res.status(409).json({ error: 'This user is already a member' });
            }

            // Check for existing pending invite
            const existingInvite = org.pendingInvites.find(
                inv => inv.email === inviteEmail && inv.expiresAt > new Date()
            );
            if (existingInvite) {
                return res.status(409).json({ error: 'An invite has already been sent to this email' });
            }

            // Add pending invite
            org.pendingInvites.push({
                email: inviteEmail,
                invitedBy: user._id,
            });

            await org.save();

            // TODO: Send invite email notification

            res.status(201).json({
                message: `Invitation sent to ${inviteEmail}`,
                invite: {
                    email: inviteEmail,
                    expiresAt: org.pendingInvites[org.pendingInvites.length - 1].expiresAt,
                },
            });
        } catch (error) {
            console.error('Error inviting member:', error);
            res.status(500).json({ error: 'Failed to send invitation' });
        }
    }
);

/**
 * POST /api/organizations/accept-invite
 * Accept an organization invite (called by the invited user)
 */
router.post('/accept-invite',
    [
        body('organizationId').isMongoId().withMessage('Valid organization ID required'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const org = await Organization.findById(req.body.organizationId);

            if (!org) {
                return res.status(404).json({ error: 'Organization not found' });
            }

            // Check for valid invite
            const inviteIndex = org.pendingInvites.findIndex(
                inv => inv.email === user.email && inv.expiresAt > new Date()
            );

            if (inviteIndex === -1) {
                return res.status(404).json({ error: 'No valid invitation found for your email' });
            }

            // Check member limit (set by the owner's plan)
            const teamAccess = await accessOfOrgOwner(org.ownerId);
            if (org.members.length >= teamAccess.maxMembers) {
                return res.status(403).json({ error: 'This organization has reached its member limit' });
            }

            // Add as member
            org.members.push({
                userId: user._id,
                role: 'member',
            });

            // Remove the used invite
            org.pendingInvites.splice(inviteIndex, 1);

            await org.save();

            // Update user's organization reference
            user.organizationId = org._id;
            await user.save();

            res.json({
                message: `You've joined ${org.name}!`,
                organization: {
                    id: org._id,
                    name: org.name,
                },
            });
        } catch (error) {
            console.error('Error accepting invite:', error);
            res.status(500).json({ error: 'Failed to accept invitation' });
        }
    }
);

/**
 * DELETE /api/organizations/invite/:email
 * Cancel a pending invite
 */
router.delete('/invite/:email', async (req, res) => {
    try {
        const user = await getMongoUser(req.user.uid);
        const org = await Organization.findById(user.organizationId);

        if (!org || !org.isOwner(user._id)) {
            return res.status(403).json({ error: 'Only the owner can cancel invitations' });
        }

        const email = decodeURIComponent(req.params.email).toLowerCase();
        org.pendingInvites = org.pendingInvites.filter(inv => inv.email !== email);
        await org.save();

        res.json({ message: 'Invitation cancelled' });
    } catch (error) {
        console.error('Error cancelling invite:', error);
        res.status(500).json({ error: 'Failed to cancel invitation' });
    }
});

/**
 * DELETE /api/organizations/members/:userId
 * Remove a member (owner only) or leave org (self)
 */
router.delete('/members/:userId',
    [param('userId').isMongoId()],
    handleValidation,
    async (req, res) => {
        try {
            const currentUser = await getMongoUser(req.user.uid);
            const org = await Organization.findById(currentUser.organizationId);

            if (!org) {
                return res.status(404).json({ error: 'Organization not found' });
            }

            const targetUserId = req.params.userId;
            const isSelf = targetUserId === currentUser._id.toString();
            const isOwner = org.isOwner(currentUser._id);

            // Owner can't leave their own org
            if (isSelf && isOwner) {
                return res.status(403).json({
                    error: 'As the owner, you cannot leave. Transfer ownership first or delete the organization.',
                });
            }

            // Only owner can remove others
            if (!isSelf && !isOwner) {
                return res.status(403).json({ error: 'Only the owner can remove members' });
            }

            // Remove from members
            org.members = org.members.filter(m => m.userId.toString() !== targetUserId);
            await org.save();

            // Clear the removed user's org reference
            const targetUser = await User.findById(targetUserId);
            if (targetUser) {
                targetUser.organizationId = null;
                await targetUser.save();
            }

            res.json({ message: isSelf ? 'You have left the organization' : 'Member removed' });
        } catch (error) {
            console.error('Error removing member:', error);
            res.status(500).json({ error: 'Failed to remove member' });
        }
    }
);

module.exports = router;
