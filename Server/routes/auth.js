// routes/auth.js - Authentication routes
const express = require('express');
const router = express.Router();
const { body } = require('express-validator');
const { handleValidation } = require('../middleware/validate');
const { verifyToken } = require('../middleware/auth');
const User = require('../models/User');
const Organization = require('../models/Organization');
const { formatTemplate } = require('../utils/fcrTemplates');
const { formatCompany } = require('../utils/company');
const { formatPorcelainTexts } = require('../utils/porcelain');
const { isAdminUser } = require('../config/billing');
const { getSiteConfig } = require('../config/site');
const { SUSPENDED } = require('../middleware/blockSuspended');
const { accessOfUser, accessOfOrgOwner, publicPlan } = require('../config/plans');

/**
 * POST /api/auth/register
 * Called after Firebase client-side authentication.
 * Creates/updates user record in MongoDB.
 */
router.post('/register',
    verifyToken,
    [
        body('name').optional().trim().isLength({ min: 1, max: 100 })
            .withMessage('Name must be between 1 and 100 characters'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const { uid, email, name: firebaseName, picture } = req.user;
            const displayName = req.body.name || firebaseName || email.split('@')[0];

            // Check if user already exists
            let user = await User.findOne({ firebaseUid: uid });

            if (user && user.isActive === false) return res.status(403).json(SUSPENDED);

            if (user) {
                // User already registered — update last login and return
                user.lastLoginAt = new Date();
                if (picture && !user.avatar) {
                    user.avatar = picture;
                }
                await user.save();

                return res.json({
                    message: 'Welcome back!',
                    user: await formatUserResponse(user),
                    isNewUser: false,
                });
            }

            // Sign-ups can be closed by an admin (admins can always sign in)
            if (!(await getSiteConfig()).signupsOpen && !isAdminUser({ email })) {
                return res.status(403).json({
                    error: 'SignupsClosed',
                    message: 'New sign-ups are closed at the moment. Please try again later or contact support.',
                });
            }

            // Create new user
            user = new User({
                firebaseUid: uid,
                email: email,
                name: displayName,
                avatar: picture || null,
                plan: 'free',
                maxProjects: 2,
                lastLoginAt: new Date(),
            });

            await user.save();

            // Auto-create a personal organization
            const org = new Organization({
                name: `${displayName}'s Team`,
                ownerId: user._id,
                members: [{
                    userId: user._id,
                    role: 'owner',
                }],
            });

            await org.save();

            // Link org to user
            user.organizationId = org._id;
            await user.save();

            console.log('New user registered:', email);

            res.status(201).json({
                message: 'Account created successfully!',
                user: await formatUserResponse(user),
                organization: {
                    id: org._id,
                    name: org.name,
                },
                isNewUser: true,
            });
        } catch (error) {
            console.error('Registration error:', error);

            if (error.code === 11000) {
                return res.status(409).json({
                    error: 'Account already exists',
                    message: 'An account with this email already exists.'
                });
            }

            res.status(500).json({
                error: 'Registration failed',
                message: 'Failed to create account. Please try again.'
            });
        }
    }
);

/**
 * GET /api/auth/me
 * Get current user profile
 */
router.get('/me', verifyToken, async (req, res) => {
    try {
        const user = await User.findOne({ firebaseUid: req.user.uid })
            .populate('organizationId', 'name ownerId members maxMembers fcrFormat fcrTemplates company porcelainTexts');

        if (!user) {
            return res.status(404).json({
                error: 'User not found',
                message: 'Please register first.'
            });
        }

        if (user.isActive === false) return res.status(403).json(SUSPENDED);

        // Update last login
        user.lastLoginAt = new Date();
        await user.save();

        // What the team may do follows the owner's plan
        const teamAccess = user.organizationId ? await accessOfOrgOwner(user.organizationId.ownerId) : null;

        res.json({
            user: await formatUserResponse(user),
            organization: user.organizationId ? {
                id: user.organizationId._id,
                name: user.organizationId.name,
                memberCount: user.organizationId.members.length,
                maxMembers: teamAccess.maxMembers,
                features: teamAccess.features,
                fcrFormat: user.organizationId.fcrFormat || null,
                fcrTemplates: (user.organizationId.fcrTemplates || []).map(formatTemplate),
                company: formatCompany(user.organizationId.company),
                porcelainTexts: formatPorcelainTexts(user.organizationId.porcelainTexts),
                isOwner: String(user.organizationId.ownerId) === String(user._id),
            } : null,
        });
    } catch (error) {
        console.error('Get profile error:', error);
        res.status(500).json({
            error: 'Failed to get profile',
            message: 'Something went wrong. Please try again.'
        });
    }
});

/**
 * PUT /api/auth/me
 * Update current user profile
 */
router.put('/me',
    verifyToken,
    [
        body('name').optional().trim().isLength({ min: 1, max: 100 })
            .withMessage('Name must be between 1 and 100 characters'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await User.findOne({ firebaseUid: req.user.uid });

            if (!user) {
                return res.status(404).json({ error: 'User not found' });
            }

            if (req.body.name) {
                user.name = req.body.name;
            }

            await user.save();

            res.json({
                message: 'Profile updated',
                user: await formatUserResponse(user),
            });
        } catch (error) {
            console.error('Update profile error:', error);
            res.status(500).json({ error: 'Failed to update profile' });
        }
    }
);

// Helper: format user object for response (strip sensitive fields)
async function formatUserResponse(user) {
    // A paid plan that ran out counts as Free
    const access = await accessOfUser(user);
    const canCreateProject = access.maxProjects === null || user.projectCount < access.maxProjects;
    return {
        id: user._id,
        email: user.email,
        name: user.name,
        avatar: user.avatar,
        plan: access.planKey,
        planName: access.planName,
        isPaidPlan: access.isPaid,
        planInfo: publicPlan(access.plan),
        planExpiresAt: access.isPaid || access.expired ? user.planExpiresAt : null,
        planExpired: access.expired,
        expiredPlanName: access.expiredPlanName,
        isAdmin: isAdminUser(user),
        projectCount: user.projectCount,
        maxProjects: access.maxProjects,
        canCreateProject,
        organizationId: user.organizationId,
        createdAt: user.createdAt,
        lastLoginAt: user.lastLoginAt,
    };
}

module.exports = router;
