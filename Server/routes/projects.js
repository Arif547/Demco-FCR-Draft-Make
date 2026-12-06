// routes/projects.js - Project CRUD routes with multi-tenancy
const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { handleValidation } = require('../middleware/validate');
const { verifyToken } = require('../middleware/auth');
const FCRProject = require('../models/FCRProject');
const User = require('../models/User');
const { accessOfUser } = require('../config/plans');

// All project routes require authentication
router.use(verifyToken);

/**
 * Helper: Get the MongoDB user from Firebase UID
 */
async function getMongoUser(firebaseUid) {
    const user = await User.findOne({ firebaseUid });
    if (!user) throw new Error('User not found in database');
    return user;
}

/** Who did it, for copyLog entries */
const copyEntry = (user) => ({ by: user.name || user.email, byId: String(user._id), at: new Date() });

/**
 * After copiedBoxes is replaced in one go (FCR Draft save, reset): keep the log for boxes still
 * copied, and credit newly copied ones to whoever saved.
 */
function syncCopyLog(copiedBoxes, oldLog, user) {
    const log = {};
    for (const [boxId, copied] of Object.entries(copiedBoxes || {})) {
        if (copied) log[boxId] = oldLog?.[boxId] || copyEntry(user);
    }
    return log;
}

/**
 * Helper: Build query filter for data isolation
 * Users can see projects they own OR projects in their organization
 */
function buildAccessFilter(user) {
    const filter = { userId: user._id };

    if (user.organizationId) {
        filter.$or = [
            { userId: user._id },
            { organizationId: user.organizationId }
        ];
        delete filter.userId;
    }

    return filter;
}

/**
 * GET /api/projects
 * Get all projects for the authenticated user (with pagination)
 */
router.get('/',
    [
        query('page').optional().isInt({ min: 1 }).toInt(),
        query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
        query('sort').optional().isIn(['updatedAt', 'createdAt', 'name', 'year']),
        query('order').optional().isIn(['asc', 'desc']),
        query('archived').optional().isBoolean().toBoolean(),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const page = req.query.page || 1;
            const limit = req.query.limit || 20;
            const sort = req.query.sort || 'updatedAt';
            const order = req.query.order === 'asc' ? 1 : -1;
            const showArchived = req.query.archived || false;

            const access = buildAccessFilter(user);
            // Old projects may have no isArchived field: they count as active
            const ACTIVE = { isArchived: { $ne: true } };
            const ARCHIVED = { isArchived: true };
            const filter = { $and: [access, showArchived ? ARCHIVED : ACTIVE] };

            const [projects, total, otherCount] = await Promise.all([
                FCRProject.find(filter)
                    .sort({ [sort]: order })
                    .skip((page - 1) * limit)
                    .limit(limit)
                    .select('name year description totalBoxes copiedCount completionPercentage isArchived fcrTemplateId fcrTemplateName createdAt updatedAt')
                    .lean(),
                FCRProject.countDocuments(filter),
                FCRProject.countDocuments({ $and: [access, showArchived ? ACTIVE : ARCHIVED] }),
            ]);

            res.json({
                projects,
                // How many are in each view, for the Active / Archived switch
                counts: showArchived ? { active: otherCount, archived: total } : { active: total, archived: otherCount },
                pagination: {
                    page,
                    limit,
                    total,
                    totalPages: Math.ceil(total / limit),
                    hasMore: page * limit < total,
                },
            });
        } catch (error) {
            console.error('Error fetching projects:', error);
            res.status(500).json({ error: 'Failed to fetch projects' });
        }
    }
);

/**
 * POST /api/projects/archive  { projectIds: string[], archived: boolean }
 * Archive finished projects (hidden from the main list, still searchable and openable) or bring them back.
 * Doesn't change "last updated", so the list keeps its order.
 */
router.post('/archive',
    [
        body('projectIds').isArray({ min: 1, max: 100 }).withMessage('Choose at least one project'),
        body('projectIds.*').isMongoId(),
        body('archived').isBoolean().toBoolean(),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const { projectIds, archived } = req.body;
            const result = await FCRProject.updateMany(
                { $and: [buildAccessFilter(user), { _id: { $in: projectIds } }] },
                { $set: { isArchived: archived } },
                { timestamps: false }
            );
            console.log(`${user.email} ${archived ? 'archived' : 'restored'} ${result.modifiedCount} projects`);
            res.json({ updated: result.modifiedCount, archived });
        } catch (error) {
            console.error('Error archiving projects:', error);
            res.status(500).json({ error: 'Failed to update projects' });
        }
    }
);

/**
 * GET /api/projects/activity?todayStart=<ISO>
 * Who copied how many boxes today and in the last 7 days, and the latest copies,
 * across every project the user can see (from each project's copyLog).
 * todayStart is the start of "today" in the user's own time zone.
 */
router.get('/activity',
    [query('todayStart').optional().isISO8601().toDate()],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const now = Date.now();
            const weekStart = new Date(now - 7 * 24 * 60 * 60 * 1000);
            let todayStart = req.query.todayStart || new Date(new Date().setHours(0, 0, 0, 0));
            if (todayStart < weekStart || todayStart > new Date(now)) todayStart = new Date(new Date().setHours(0, 0, 0, 0));

            // One row per logged copy from the last 7 days
            const base = [
                { $match: buildAccessFilter(user) },
                { $project: { name: 1, year: 1, processedData: 1, log: { $objectToArray: { $ifNull: ['$copyLog', {}] } } } },
                { $unwind: '$log' },
                { $match: { 'log.v.at': { $gte: weekStart } } },
            ];

            const [people, recent] = await Promise.all([
                FCRProject.aggregate([
                    ...base,
                    {
                        $group: {
                            _id: '$log.v.byId',
                            by: { $last: '$log.v.by' },
                            week: { $sum: 1 },
                            today: { $sum: { $cond: [{ $gte: ['$log.v.at', todayStart] }, 1, 0] } },
                            lastAt: { $max: '$log.v.at' },
                        },
                    },
                    { $sort: { week: -1 } },
                    { $limit: 20 },
                ]),
                FCRProject.aggregate([
                    ...base,
                    { $sort: { 'log.v.at': -1 } },
                    { $limit: 15 },
                    {
                        $project: {
                            _id: 0,
                            projectId: '$_id',
                            projectName: '$name',
                            year: 1,
                            boxId: '$log.k',
                            by: '$log.v.by',
                            byId: '$log.v.byId',
                            at: '$log.v.at',
                            box: { $first: { $filter: { input: '$processedData', cond: { $eq: ['$$this.id', '$log.k'] } } } },
                        },
                    },
                    { $project: { projectId: 1, projectName: 1, year: 1, boxId: 1, by: 1, byId: 1, at: 1, invoiceNo: '$box.invoiceNo', index: '$box.index' } },
                ]),
            ]);

            res.json({
                todayStart,
                weekStart,
                totals: {
                    today: people.reduce((n, p) => n + p.today, 0),
                    week: people.reduce((n, p) => n + p.week, 0),
                },
                people: people.map((p) => ({ byId: p._id, by: p.by, today: p.today, week: p.week, lastAt: p.lastAt })),
                recent,
            });
        } catch (error) {
            console.error('Error loading activity:', error);
            res.status(500).json({ error: 'Failed to load activity' });
        }
    }
);

/**
 * GET /api/projects/search?q=5002&limit=30
 * Find boxes across all projects the user can see, by invoice no., PO, LC/contract,
 * EXP serial or description. Exact invoice matches come first.
 * (Defined before /:id so "search" is not read as a project ID.)
 */
const SEARCH_FIELDS = [
    ['invoiceNo', 'Invoice no.'],
    ['poNumbers', 'PO'],
    ['lcContact', 'LC / contract'],
    ['expSerial', 'EXP serial'],
    ['goods', 'Goods'],
    ['description', 'Description'],
];
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

router.get('/search',
    [
        query('q').isString().trim().isLength({ min: 2, max: 60 }).withMessage('Type at least 2 characters'),
        query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const q = req.query.q.trim();
            const limit = req.query.limit || 30;
            const rx = new RegExp(escapeRegex(q), 'i');
            const boxMatch = { $or: SEARCH_FIELDS.map(([f]) => ({ [`processedData.${f}`]: rx })) };

            const rows = await FCRProject.aggregate([
                // $and: the access filter can carry its own $or (team projects)
                { $match: { $and: [buildAccessFilter(user), boxMatch] } },
                { $unwind: '$processedData' },
                { $match: boxMatch },
                { $sort: { updatedAt: -1, 'processedData.index': 1 } },
                { $limit: 500 },
                {
                    $project: {
                        _id: 0,
                        projectId: '$_id',
                        projectName: '$name',
                        year: 1,
                        updatedAt: 1,
                        copiedBoxes: 1,
                        box: '$processedData',
                    },
                },
            ]);

            const lower = q.toLowerCase();
            const results = rows
                .map((r) => {
                    const matchedIn = SEARCH_FIELDS.filter(([f]) => rx.test(String(r.box[f] || ''))).map(([f, label]) => ({
                        field: f,
                        label,
                        value: r.box[f],
                    }));
                    return {
                        projectId: r.projectId,
                        projectName: r.projectName,
                        year: r.year,
                        boxId: r.box.id,
                        index: r.box.index,
                        invoiceNo: r.box.invoiceNo,
                        invoiceDate: r.box.invoiceDate,
                        poNumbers: r.box.poNumbers,
                        description: r.box.description,
                        edited: Boolean(r.box.edited),
                        copied: Boolean(r.copiedBoxes && r.copiedBoxes[r.box.id]),
                        exact: String(r.box.invoiceNo || '').toLowerCase() === lower,
                        matchedIn,
                    };
                })
                // Exact invoice matches first; otherwise keep newest project first
                .sort((a, b) => Number(b.exact) - Number(a.exact));

            res.json({ query: q, total: results.length, results: results.slice(0, limit), more: results.length > limit });
        } catch (error) {
            console.error('Error searching projects:', error);
            res.status(500).json({ error: 'Search failed' });
        }
    }
);

/**
 * POST /api/projects/invoice-lookup
 * Which of these invoice numbers are already in a saved project?
 * Body: { invoiceNos: string[], excludeProjectId?: string } (exclude = the project being updated)
 */
router.post('/invoice-lookup',
    [
        body('invoiceNos').isArray({ min: 1, max: 5000 }).withMessage('Send 1 to 5000 invoice numbers'),
        body('invoiceNos.*').isString().trim().isLength({ max: 60 }),
        body('excludeProjectId').optional({ values: 'null' }).isMongoId(),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const wanted = [...new Set(req.body.invoiceNos.map((v) => v.trim()).filter(Boolean))];
            if (wanted.length === 0) return res.json({ matches: [] });

            // Compare without case: store each number upper-cased, and look up the usual spellings
            const variants = [...new Set(wanted.flatMap((v) => [v, v.toUpperCase(), v.toLowerCase()]))];
            const wantedKeys = new Map(wanted.map((v) => [v.toUpperCase(), v]));

            const filters = [buildAccessFilter(user), { 'processedData.invoiceNo': { $in: variants } }];
            if (req.body.excludeProjectId) {
                filters.push({ _id: { $ne: new mongoose.Types.ObjectId(req.body.excludeProjectId) } });
            }

            const rows = await FCRProject.aggregate([
                { $match: { $and: filters } },
                { $unwind: '$processedData' },
                { $match: { 'processedData.invoiceNo': { $in: variants } } },
                { $sort: { updatedAt: -1, 'processedData.index': 1 } },
                { $limit: 5000 },
                {
                    $project: {
                        _id: 0,
                        projectId: '$_id',
                        projectName: '$name',
                        year: 1,
                        copiedBoxes: 1,
                        boxId: '$processedData.id',
                        index: '$processedData.index',
                        invoiceNo: '$processedData.invoiceNo',
                    },
                },
            ]);

            const matches = rows
                .filter((r) => wantedKeys.has(String(r.invoiceNo).trim().toUpperCase()))
                .map((r) => ({
                    // The number as it is written in the uploaded sheet
                    invoiceNo: wantedKeys.get(String(r.invoiceNo).trim().toUpperCase()),
                    projectId: r.projectId,
                    projectName: r.projectName,
                    year: r.year,
                    boxId: r.boxId,
                    index: r.index,
                    copied: Boolean(r.copiedBoxes && r.copiedBoxes[r.boxId]),
                }));

            res.json({ matches });
        } catch (error) {
            console.error('Error looking up invoices:', error);
            res.status(500).json({ error: 'Could not check invoices' });
        }
    }
);

/**
 * GET /api/projects/:id
 * Get a single project by ID (with ownership check)
 */
router.get('/:id',
    [param('id').isMongoId().withMessage('Invalid project ID')],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const filter = buildAccessFilter(user);
            filter._id = req.params.id;

            const project = await FCRProject.findOne(filter);

            if (!project) {
                return res.status(404).json({ error: 'Project not found' });
            }

            res.json(project);
        } catch (error) {
            console.error('Error fetching project:', error);
            res.status(500).json({ error: 'Failed to fetch project' });
        }
    }
);

/**
 * POST /api/projects
 * Create a new project (with plan limit enforcement)
 */
router.post('/',
    [
        body('name').notEmpty().trim().isLength({ min: 1, max: 100 })
            .withMessage('Project name is required (max 100 chars)'),
        body('year').notEmpty().isInt({ min: 2000, max: 2099 })
            .withMessage('Valid year is required (2000-2099)'),
        body('processedData').isArray({ min: 1 })
            .withMessage('Processed data must be a non-empty array'),
        body('fcrTemplateId').optional({ nullable: true }).isString().isLength({ max: 40 }),
        body('fcrTemplateName').optional({ nullable: true }).isString().isLength({ max: 60 }),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);

            // Check plan limits
            const access = await accessOfUser(user);
            if (access.maxProjects !== null && user.projectCount >= access.maxProjects) {
                const more = access.isPaid ? 'Ask for a bigger plan' : 'Upgrade your plan';
                return res.status(403).json({
                    error: 'Plan limit reached',
                    message: `You've reached the limit of ${access.maxProjects} projects on the ${access.planName} plan. ${more} to save more.`,
                    upgradeRequired: true,
                });
            }

            const { name, year, processedData, copiedBoxes, description, fcrTemplateId, fcrTemplateName } = req.body;

            // Check for duplicate name+year within user's scope
            const existingProject = await FCRProject.findOne({
                userId: user._id,
                name: name.trim(),
                year: parseInt(year),
            });

            if (existingProject) {
                return res.status(409).json({
                    error: 'Project with this name and year already exists'
                });
            }

            const project = new FCRProject({
                name: name.trim(),
                year: parseInt(year),
                description: description || '',
                userId: user._id,
                organizationId: user.organizationId || null,
                processedData,
                copiedBoxes: copiedBoxes || {},
                copyLog: syncCopyLog(copiedBoxes, null, user),
                fcrTemplateId: fcrTemplateId || null,
                fcrTemplateName: fcrTemplateId ? fcrTemplateName || null : null,
            });

            const savedProject = await project.save();

            // Increment user's project count
            await User.findByIdAndUpdate(user._id, { $inc: { projectCount: 1 } });

            console.log('Project created:', savedProject.name, 'by user:', user.email);
            res.status(201).json(savedProject);
        } catch (error) {
            console.error('Error creating project:', error);

            if (error.code === 11000) {
                return res.status(409).json({
                    error: 'A project with this name and year already exists'
                });
            }

            res.status(500).json({ error: 'Failed to create project' });
        }
    }
);

/**
 * PUT /api/projects/:id
 * Update a project (with ownership check)
 */
router.put('/:id',
    [
        param('id').isMongoId().withMessage('Invalid project ID'),
        body('name').optional().trim().isLength({ min: 1, max: 100 }),
        body('year').optional().isInt({ min: 2000, max: 2099 }),
        body('fcrTemplateId').optional({ nullable: true }).isString().isLength({ max: 40 }),
        body('fcrTemplateName').optional({ nullable: true }).isString().isLength({ max: 60 }),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const filter = buildAccessFilter(user);
            filter._id = req.params.id;

            const project = await FCRProject.findOne(filter);

            if (!project) {
                return res.status(404).json({ error: 'Project not found' });
            }

            const { name, year, processedData, copiedBoxes, description, fcrTemplateId, fcrTemplateName } = req.body;

            if (name && name.trim()) project.name = name.trim();
            if (fcrTemplateId !== undefined) {
                project.fcrTemplateId = fcrTemplateId || null;
                project.fcrTemplateName = fcrTemplateId ? fcrTemplateName || null : null;
            }
            if (year) project.year = parseInt(year);
            if (description !== undefined) project.description = description;
            if (processedData) {
                // Boxes sent again from the generator keep the team's notes
                const oldNotes = new Map(project.processedData.filter((b) => b.note).map((b) => [b.id, b.note]));
                project.processedData = processedData.map((b) =>
                    b.note === undefined && oldNotes.has(b.id) ? { ...b, note: oldNotes.get(b.id) } : b
                );
            }
            if (copiedBoxes !== undefined) {
                project.copiedBoxes = copiedBoxes;
                project.copyLog = syncCopyLog(copiedBoxes, project.copyLog, user);
                project.markModified('copyLog');
            }

            const updatedProject = await project.save();

            console.log('Project updated:', updatedProject.name, 'by user:', user.email);
            res.json(updatedProject);
        } catch (error) {
            console.error('Error updating project:', error);
            res.status(500).json({ error: 'Failed to update project' });
        }
    }
);

/**
 * PUT /api/projects/:id/boxes/:boxId/note  { text }
 * Pin a short note to a box for the team ("LC date missing"). Empty text removes it.
 */
router.put('/:id/boxes/:boxId/note',
    [
        param('id').isMongoId().withMessage('Invalid project ID'),
        param('boxId').isString().isLength({ min: 1, max: 40 }),
        body('text').isString().withMessage('Note text is required')
            .isLength({ max: 300 }).withMessage('Keep the note under 300 characters'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const text = req.body.text.trim();
            const note = text ? { text, by: user.name || user.email, byId: String(user._id), at: new Date() } : null;

            // Only this box's note changes, so it can't overwrite a teammate's copy or edit
            const result = await FCRProject.updateOne(
                { $and: [buildAccessFilter(user), { _id: req.params.id, 'processedData.id': req.params.boxId }] },
                { $set: { 'processedData.$.note': note } }
            );
            if (result.matchedCount === 0) return res.status(404).json({ error: 'Box not found' });
            res.json({ note });
        } catch (error) {
            console.error('Error saving note:', error);
            res.status(500).json({ error: 'Failed to save the note' });
        }
    }
);

/**
 * PUT /api/projects/:id/boxes/:boxId
 * Edit one box's text before copying: { text }  or  { restore: true } to go back to the generated text.
 */
router.put('/:id/boxes/:boxId',
    [
        param('id').isMongoId().withMessage('Invalid project ID'),
        param('boxId').isString().isLength({ min: 1, max: 40 }),
        body('restore').optional().isBoolean(),
        // text is required unless restoring
        body('text').if((value, { req }) => req.body.restore !== true)
            .isString().withMessage('Text is required')
            .custom((v) => v.trim().length > 0).withMessage('The box can’t be empty')
            .isLength({ max: 4000 }).withMessage('Text is too long (max 4000 characters)'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const filter = buildAccessFilter(user);
            filter._id = req.params.id;

            const project = await FCRProject.findOne(filter);
            if (!project) return res.status(404).json({ error: 'Project not found' });

            const box = project.processedData.find((b) => b.id === req.params.boxId);
            if (!box) return res.status(404).json({ error: 'Box not found' });

            const original = box.edited && box.originalText != null ? box.originalText : box.formattedText;
            const text = req.body.restore === true ? original : req.body.text;

            box.formattedText = text;
            box.edited = text !== original;
            box.originalText = box.edited ? original : null;
            await project.save();

            res.json({ box: { id: box.id, formattedText: box.formattedText, edited: box.edited, originalText: box.originalText } });
        } catch (error) {
            console.error('Error editing box:', error);
            res.status(500).json({ error: 'Failed to save the box' });
        }
    }
);

/**
 * GET /api/projects/:id/copy-status
 * Just which boxes are copied and by whom, so an open project page can pick up teammates' copies.
 */
router.get('/:id/copy-status',
    [param('id').isMongoId().withMessage('Invalid project ID')],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const project = await FCRProject.findOne({ $and: [buildAccessFilter(user), { _id: req.params.id }] })
                .select('copiedBoxes copyLog processedData.id processedData.note')
                .lean();
            if (!project) return res.status(404).json({ error: 'Project not found' });
            const notes = {};
            for (const b of project.processedData || []) if (b.note) notes[b.id] = b.note;
            res.json({ copiedBoxes: project.copiedBoxes || {}, copyLog: project.copyLog || {}, notes });
        } catch (error) {
            console.error('Error reading copy status:', error);
            res.status(500).json({ error: 'Failed to read copy status' });
        }
    }
);

/**
 * PUT /api/projects/:id/copy-status
 * Update copy status for a specific box (lightweight endpoint)
 */
router.put('/:id/copy-status',
    [
        param('id').isMongoId().withMessage('Invalid project ID'),
        // Used as a field name in the update, so only plain ids like box_12
        body('boxId').isString().matches(/^[\w-]{1,64}$/).withMessage('Invalid box ID'),
        body('isCopied').isBoolean().withMessage('isCopied must be a boolean'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);
            const filter = buildAccessFilter(user);
            filter._id = req.params.id;

            const { boxId, isCopied } = req.body;

            let update;
            if (isCopied) {
                update = { $set: { [`copiedBoxes.${boxId}`]: true, [`copyLog.${boxId}`]: copyEntry(user) } };
            } else {
                update = { $unset: { [`copiedBoxes.${boxId}`]: '', [`copyLog.${boxId}`]: '' } };
            }

            const project = await FCRProject.findOneAndUpdate(
                filter,
                update,
                { new: true }
            );

            if (!project) {
                return res.status(404).json({ error: 'Project not found' });
            }

            // Update computed fields
            project.copiedCount = Object.keys(project.copiedBoxes || {}).length;
            project.completionPercentage = project.totalBoxes > 0
                ? Math.round((project.copiedCount / project.totalBoxes) * 100)
                : 0;
            await project.save();

            res.json({
                copiedBoxes: project.copiedBoxes,
                copyLog: project.copyLog || {},
                copiedCount: project.copiedCount,
                completionPercentage: project.completionPercentage,
            });
        } catch (error) {
            console.error('Error updating copy status:', error);
            res.status(500).json({ error: 'Failed to update copy status' });
        }
    }
);

/**
 * DELETE /api/projects/:id
 * Delete a project (with ownership check)
 */
router.delete('/:id',
    [param('id').isMongoId().withMessage('Invalid project ID')],
    handleValidation,
    async (req, res) => {
        try {
            const user = await getMongoUser(req.user.uid);

            // Only the project owner can delete (not org members)
            const project = await FCRProject.findOne({
                _id: req.params.id,
                userId: user._id,
            });

            if (!project) {
                return res.status(404).json({
                    error: 'Project not found or you don\'t have permission to delete it'
                });
            }

            await FCRProject.findByIdAndDelete(req.params.id);

            // Decrement user's project count
            await User.findByIdAndUpdate(user._id, {
                $inc: { projectCount: -1 }
            });

            res.json({ message: 'Project deleted successfully' });
        } catch (error) {
            console.error('Error deleting project:', error);
            res.status(500).json({ error: 'Failed to delete project' });
        }
    }
);

module.exports = router;
