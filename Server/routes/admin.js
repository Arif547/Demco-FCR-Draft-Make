// routes/admin.js - site admin dashboard: overview, payments to check, payment methods, users and plans
const express = require('express');
const router = express.Router();
const { body, param, query } = require('express-validator');
const { handleValidation } = require('../middleware/validate');
const { verifyToken } = require('../middleware/auth');
const { requireAdmin } = require('../middleware/requireAdmin');
const User = require('../models/User');
const Payment = require('../models/Payment');
const FCRProject = require('../models/FCRProject');
const Organization = require('../models/Organization');
const Feedback = require('../models/Feedback');
const ErrorLog = require('../models/ErrorLog');
const {
    MAX_METHODS, TYPE_NAMES, cleanMethod, getBillingConfig, saveBillingConfig, resetBillingConfig, isAdminUser,
} = require('../config/billing');
const Plan = require('../models/Plan');
const AdminLog = require('../models/AdminLog');
const { logAdmin } = require('../utils/adminLog');
const { cleanPorcelainTexts } = require('../utils/porcelain');
const { TONES, getSiteConfig, saveSiteConfig } = require('../config/site');
const {
    FREE_KEY, MAX_PLANS, MAX_PERKS, getPlans, invalidatePlans, resolvePlan, effectiveLimits, publicPlan,
} = require('../config/plans');

router.use(verifyToken, requireAdmin);

const DAY = 24 * 60 * 60 * 1000;
// Projects saved before accounts existed (or by the old site) have no owner, so nobody can open them
const UNOWNED = { userId: null };
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The plan a user is on now (an ended or deleted paid plan counts as Free) */
const planState = (u, plans) => {
    const { plan, expired } = resolvePlan(u, plans);
    const limits = effectiveLimits(plan, u);
    return { key: plan.key, name: plan.name, expired, maxProjects: limits.maxProjects, maxMembers: limits.maxMembers, overridden: limits.overridden, paid: plan.key !== FREE_KEY };
};

const formatUser = (u, plans) => {
    const state = planState(u, plans);
    const held = plans.find((p) => p.key === u.plan);
    return {
    id: u._id,
    name: u.name,
    email: u.email,
    plan: state.key,
    planName: state.name,
    isPaidPlan: state.paid,
    planExpiresAt: state.paid || state.expired ? u.planExpiresAt : null,
    planExpired: state.expired,
    expiredPlanName: state.expired ? held?.name || u.plan : null,
    projectCount: u.projectCount,
    maxProjects: state.maxProjects,
    maxMembers: state.maxMembers,
    limitOverrides: { maxProjects: state.overridden.maxProjects ? (u.limitOverrides.maxProjects < 0 ? 'unlimited' : u.limitOverrides.maxProjects) : null, maxMembers: state.overridden.maxMembers ? u.limitOverrides.maxMembers : null },
    planProjects: plans.find((p) => p.key === state.key)?.maxProjects ?? null,
    planMembers: plans.find((p) => p.key === state.key)?.maxMembers ?? null,
    isAdmin: isAdminUser(u),
    isActive: u.isActive,
    lastLoginAt: u.lastLoginAt,
    lastActiveAt: u.lastActiveAt || null,
    activeDays30: activeDaysSince(u, 30),
    createdAt: u.createdAt,
    };
};

/** How many of the last n days the user used the app */
const activeDaysSince = (u, n) => {
    const from = new Date(Date.now() - (n - 1) * DAY).toISOString().slice(0, 10);
    return (u.activeDays || []).filter((d) => d >= from).length;
};

const formatPayment = (p, plans) => ({
    id: p._id,
    amount: p.amount,
    method: p.method,
    methodId: p.methodId,
    methodLabel: p.methodLabel || TYPE_NAMES[p.method] || 'bKash',
    plan: p.plan,
    planName: p.planName || plans.find((x) => x.key === p.plan)?.name || p.plan,
    days: p.days || plans.find((x) => x.key === p.plan)?.durationDays || null,
    senderNumber: p.senderNumber,
    trxId: p.trxId,
    status: p.status,
    rejectReason: p.rejectReason,
    grantedUntil: p.grantedUntil,
    createdAt: p.createdAt,
    reviewedAt: p.reviewedAt,
    user: p.userId && p.userId._id
        ? { id: p.userId._id, name: p.userId.name, email: p.userId.email, plan: planState(p.userId, plans).key, planName: planState(p.userId, plans).name, planExpiresAt: p.userId.planExpiresAt }
        : null,
    reviewedBy: p.reviewedBy && p.reviewedBy._id ? { id: p.reviewedBy._id, name: p.reviewedBy.name } : null,
});

const pageParams = [
    query('page').optional().isInt({ min: 1 }).toInt(),
    query('limit').optional().isInt({ min: 1, max: 100 }).toInt(),
];

/** Users on a live paid plan: matches no-end plans by key, ending plans by key and a future end date */
const livePaidFilter = (plans, now = new Date()) => {
    const paid = plans.filter((p) => p.key !== FREE_KEY);
    const open = paid.filter((p) => p.durationDays === 0).map((p) => p.key);
    const ending = paid.filter((p) => p.durationDays > 0).map((p) => p.key);
    return { $or: [{ plan: { $in: open } }, { plan: { $in: ending }, planExpiresAt: { $gt: now } }] };
};

/**
 * GET /api/admin/stats
 */
router.get('/stats', async (req, res) => {
    try {
        const now = new Date();
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
        const plans = await getPlans();
        const live = livePaidFilter(plans, now);
        const ending = plans.filter((p) => p.key !== FREE_KEY && p.durationDays > 0).map((p) => p.key);

        const [totalUsers, newUsers30d, newUsers7d, paidUsers, expiringSoon, pendingPayments, projects, unownedProjects, revenue,
            feedbackNew, errors24h, byPlan, revenueMonths, revenueTotal, revenueByPlan] = await Promise.all([
            User.countDocuments({}),
            User.countDocuments({ createdAt: { $gte: new Date(now - 30 * DAY) } }),
            User.countDocuments({ createdAt: { $gte: new Date(now - 7 * DAY) } }),
            User.countDocuments(live),
            User.countDocuments({ plan: { $in: ending }, planExpiresAt: { $gt: now, $lte: new Date(now.getTime() + 14 * DAY) } }),
            Payment.countDocuments({ status: 'pending' }),
            FCRProject.countDocuments({}),
            FCRProject.countDocuments(UNOWNED),
            Payment.aggregate([
                { $match: { status: 'approved', reviewedAt: { $gte: monthStart } } },
                { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } },
            ]),
            Feedback.countDocuments({ status: 'new' }),
            ErrorLog.countDocuments({ lastAt: { $gte: new Date(now - DAY) } }),
            // How many users hold each plan right now (ended plans are counted as Free below)
            User.aggregate([
                { $group: { _id: { plan: '$plan', live: { $gt: ['$planExpiresAt', now] } }, n: { $sum: 1 } } },
            ]),
            Payment.aggregate([
                { $match: { status: 'approved', reviewedAt: { $gte: sixMonthsAgo } } },
                { $group: { _id: { y: { $year: '$reviewedAt' }, m: { $month: '$reviewedAt' } }, total: { $sum: '$amount' }, count: { $sum: 1 } } },
            ]),
            Payment.aggregate([{ $match: { status: 'approved' } }, { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
            Payment.aggregate([{ $match: { status: 'approved' } }, { $group: { _id: '$plan', total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
        ]);

        // Users per plan: an ended or deleted plan counts as Free
        const counts = Object.fromEntries(plans.map((p) => [p.key, 0]));
        for (const row of byPlan) {
            const plan = plans.find((p) => p.key === row._id.plan);
            const holds = plan && plan.key !== FREE_KEY && (plan.durationDays === 0 || row._id.live);
            counts[holds ? plan.key : FREE_KEY] += row.n;
        }
        const earned = Object.fromEntries(revenueByPlan.map((r) => [r._id, r]));

        // The last six months, oldest first, with zeros for quiet months
        const months = [];
        for (let k = 5; k >= 0; k -= 1) {
            const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
            const hit = revenueMonths.find((r) => r._id.y === d.getFullYear() && r._id.m === d.getMonth() + 1);
            months.push({ label: d.toLocaleString('en-US', { month: 'short' }), year: d.getFullYear(), total: hit?.total || 0, count: hit?.count || 0 });
        }

        res.json({
            totalUsers,
            newUsers30d,
            newUsers7d,
            proUsers: paidUsers,
            paidUsers,
            expiringSoon,
            pendingPayments,
            feedbackNew,
            errors24h,
            projects,
            unownedProjects,
            revenueThisMonth: revenue[0]?.total || 0,
            paymentsThisMonth: revenue[0]?.count || 0,
            revenueTotal: revenueTotal[0]?.total || 0,
            paymentsTotal: revenueTotal[0]?.count || 0,
            revenueMonths: months,
            planBreakdown: plans.map((p) => ({
                key: p.key, name: p.name, users: counts[p.key] || 0, enabled: p.enabled, priceBdt: p.priceBdt,
                revenue: earned[p.key]?.total || 0, payments: earned[p.key]?.count || 0,
            })),
            billing: await getBillingConfig(),
        });
    } catch (error) {
        console.error('Admin stats error:', error);
        res.status(500).json({ error: 'Failed to load stats' });
    }
});

/**
 * PUT /api/admin/billing  { methods: [{ id?, type, enabled, label, number, accountType,
 *   bankName, accountName, accountNumber, branch, routingNumber, details, note }] }
 * Saves the whole list of payment methods (prices are set on the plans). With no method turned on, payments are closed.
 * Payments already reported keep the amount and method they were sent with.
 */
router.put('/billing',
    [
        // Prices now belong to plans; this one is only kept for older pages
        body('proYearlyPriceBdt').optional().isInt({ min: 1, max: 1000000 }).toInt()
            .withMessage('Price must be a whole number of taka, from 1 to 1,000,000'),
        body('methods').isArray({ max: MAX_METHODS }).withMessage(`Add at most ${MAX_METHODS} payment methods`),
    ],
    handleValidation,
    async (req, res) => {
        const methods = [];
        for (const [i, raw] of req.body.methods.entries()) {
            const result = cleanMethod(raw);
            if (result.error) {
                const name = raw?.label || TYPE_NAMES[raw?.type] || 'method';
                return res.status(400).json({
                    error: 'Validation Error',
                    details: [{ field: `methods[${i}]`, index: i, message: `${name}: ${result.error}` }],
                });
            }
            methods.push(result.method);
        }

        try {
            const billing = await saveBillingConfig(
                { proYearlyPriceBdt: req.body.proYearlyPriceBdt ?? (await getBillingConfig()).proYearlyPriceBdt, methods },
                req.dbUser.name || req.dbUser.email
            );
            console.log(`Billing settings changed by ${req.dbUser.email}`);
            logAdmin(req, 'billing.update', `Saved the payment methods (${methods.filter((m) => m.enabled).length} on)`);
            res.json({ message: 'Payment settings saved', billing });
        } catch (error) {
            console.error('Save billing settings error:', error);
            res.status(500).json({ error: 'Failed to save payment settings' });
        }
    }
);

/**
 * DELETE /api/admin/billing - forget the saved settings and use the server's .env values again
 */
router.delete('/billing', async (req, res) => {
    try {
        const billing = await resetBillingConfig();
        console.log(`Billing settings reset to .env by ${req.dbUser.email}`);
        logAdmin(req, 'billing.reset', 'Went back to the payment methods in the .env file');
        res.json({ message: 'Using the server’s .env values', billing });
    } catch (error) {
        console.error('Reset billing settings error:', error);
        res.status(500).json({ error: 'Failed to reset payment settings' });
    }
});

/**
 * GET /api/admin/payments?status=pending|approved|rejected|all&page&limit
 */
router.get('/payments',
    [query('status').optional().isIn(['pending', 'approved', 'rejected', 'all']), ...pageParams],
    handleValidation,
    async (req, res) => {
        try {
            const { status = 'pending', page = 1, limit = 25 } = req.query;
            const filter = status === 'all' ? {} : { status };
            const [payments, total] = await Promise.all([
                Payment.find(filter)
                    .sort({ createdAt: status === 'pending' ? 1 : -1 }) // oldest pending first
                    .skip((page - 1) * limit)
                    .limit(limit)
                    .populate('userId', 'name email plan planExpiresAt')
                    .populate('reviewedBy', 'name'),
                Payment.countDocuments(filter),
            ]);
            const plans = await getPlans();
            res.json({ payments: payments.map((p) => formatPayment(p, plans)), total, page, pages: Math.max(1, Math.ceil(total / limit)) });
        } catch (error) {
            console.error('Admin payments error:', error);
            res.status(500).json({ error: 'Failed to load payments' });
        }
    }
);

/**
 * POST /api/admin/payments/:id/approve
 * Puts the user on the plan they paid for. The same plan adds its length on top of any time they
 * still have; a different plan starts today.
 */
router.post('/payments/:id/approve',
    [param('id').isMongoId()],
    handleValidation,
    async (req, res) => {
        const plans = await getPlans();
        // Claim the payment first, so two admins can't approve it twice
        const payment = await Payment.findOneAndUpdate(
            { _id: req.params.id, status: 'pending' },
            { status: 'approved', reviewedBy: req.dbUser._id, reviewedAt: new Date() },
            { new: true }
        ).catch(() => null);
        if (!payment) return res.status(409).json({ error: 'This payment was already reviewed or does not exist' });

        try {
            const user = await User.findById(payment.userId);
            if (!user) throw new Error('User not found');

            const plan = plans.find((p) => p.key === payment.plan);
            if (!plan || plan.key === FREE_KEY) throw Object.assign(new Error('Plan gone'), { gone: true });
            // Older payments have no length saved: use the plan's
            const days = payment.days || plan.durationDays;

            const current = resolvePlan(user, plans);
            const stacks = current.plan.key === plan.key && current.expiresAt;
            const start = stacks ? new Date(current.expiresAt).getTime() : Date.now();
            user.plan = plan.key;
            user.planExpiresAt = new Date(start + days * DAY);
            await user.save();

            payment.grantedUntil = user.planExpiresAt;
            await payment.save();

            console.log(`Payment ${payment.trxId} approved by ${req.dbUser.email}; ${user.email} is on ${plan.name} until ${user.planExpiresAt.toISOString()}`);
            logAdmin(req, 'payment.approve', `Approved ${payment.trxId} (৳${payment.amount}): ${user.email} is on ${plan.name} until ${user.planExpiresAt.toISOString().slice(0, 10)}`);
            res.json({ message: 'Payment approved', payment: formatPayment(payment, plans), user: formatUser(user, plans) });
        } catch (error) {
            // Put the payment back so it can be approved again
            await Payment.updateOne({ _id: payment._id }, { status: 'pending', reviewedBy: null, reviewedAt: null });
            if (error.gone) {
                return res.status(409).json({ error: 'The plan this payment was for no longer exists. Reject the payment, or bring the plan back first.' });
            }
            console.error('Approve payment error:', error);
            res.status(500).json({ error: 'Failed to approve payment' });
        }
    }
);

/**
 * POST /api/admin/payments/:id/reject  { reason? }
 */
router.post('/payments/:id/reject',
    [param('id').isMongoId(), body('reason').optional({ nullable: true }).isString().trim().isLength({ max: 200 })],
    handleValidation,
    async (req, res) => {
        try {
            const payment = await Payment.findOneAndUpdate(
                { _id: req.params.id, status: 'pending' },
                {
                    status: 'rejected',
                    reviewedBy: req.dbUser._id,
                    reviewedAt: new Date(),
                    rejectReason: req.body.reason || null,
                },
                { new: true }
            );
            if (!payment) return res.status(409).json({ error: 'This payment was already reviewed or does not exist' });
            console.log(`Payment ${payment.trxId} rejected by ${req.dbUser.email}`);
            logAdmin(req, 'payment.reject', `Rejected ${payment.trxId} (৳${payment.amount})${payment.rejectReason ? `: ${payment.rejectReason}` : ''}`);
            res.json({ message: 'Payment rejected', payment: formatPayment(payment, await getPlans()) });
        } catch (error) {
            console.error('Reject payment error:', error);
            res.status(500).json({ error: 'Failed to reject payment' });
        }
    }
);

/**
 * GET /api/admin/users?search&plan=all|free|paid|expiring|<plan key>&page&limit
 */
router.get('/users',
    [
        query('search').optional().isString().trim().isLength({ max: 100 }),
        // all, free, paid (any paid plan), expiring (a paid plan ending within 14 days), or a plan key
        query('plan').optional().matches(/^[a-z0-9-]{1,30}$/),
        // new = newest accounts first, active = most recently active first
        query('sort').optional().isIn(['new', 'active']),
        ...pageParams,
    ],
    handleValidation,
    async (req, res) => {
        try {
            const { search = '', plan = 'all', sort = 'new', page = 1, limit = 25 } = req.query;
            const now = new Date();
            const filter = {};
            if (search) {
                const rx = new RegExp(escapeRegex(search), 'i');
                filter.$or = [{ name: rx }, { email: rx }];
            }
            const plans = await getPlans();
            const live = livePaidFilter(plans, now);
            const endingKeys = plans.filter((p) => p.key !== FREE_KEY && p.durationDays > 0).map((p) => p.key);
            const chosen = plans.find((p) => p.key === plan);
            const and = [];
            if (plan === 'paid') and.push(live);
            else if (plan === 'free') and.push({ $nor: [live] });
            else if (plan === 'expiring') {
                and.push({ plan: { $in: endingKeys }, planExpiresAt: { $gt: now, $lte: new Date(now.getTime() + 14 * DAY) } });
            } else if (chosen && chosen.key === FREE_KEY) and.push({ $nor: [live] });
            else if (chosen) and.push(chosen.durationDays === 0 ? { plan: chosen.key } : { plan: chosen.key, planExpiresAt: { $gt: now } });
            else if (plan !== 'all') and.push({ _id: null }); // a plan that no longer exists matches nobody
            if (and.length) filter.$and = and;

            const [users, total] = await Promise.all([
                User.find(filter)
                    .sort(plan === 'expiring' ? { planExpiresAt: 1 } : sort === 'active' ? { lastActiveAt: -1, lastLoginAt: -1 } : { createdAt: -1 })
                    .skip((page - 1) * limit)
                    .limit(limit),
                User.countDocuments(filter),
            ]);
            // What each of these users has built: their own projects, boxes and copied boxes
            const mine = await FCRProject.aggregate([
                { $match: { userId: { $in: users.map((u) => u._id) } } },
                { $group: { _id: '$userId', projects: { $sum: 1 }, boxes: { $sum: '$totalBoxes' }, copied: { $sum: '$copiedCount' }, lastChanged: { $max: '$updatedAt' } } },
            ]);
            const stats = new Map(mine.map((s) => [String(s._id), s]));
            res.json({
                users: users.map((u) => {
                    const s = stats.get(String(u._id));
                    return { ...formatUser(u, plans), usage: { boxes: s?.boxes || 0, copied: s?.copied || 0, lastProjectChange: s?.lastChanged || null } };
                }),
                total, page, pages: Math.max(1, Math.ceil(total / limit)),
            });
        } catch (error) {
            console.error('Admin users error:', error);
            res.status(500).json({ error: 'Failed to load users' });
        }
    }
);

/**
 * GET /api/admin/feedback?status=all|new|read|done&page&limit  -> { items, total, page, pages, counts: { new, read, done } }
 * PUT /api/admin/feedback/:id  { status }
 * DELETE /api/admin/feedback/:id
 */
router.get('/feedback',
    [query('status').optional().isIn(['all', ...Feedback.STATUSES]), ...pageParams],
    handleValidation,
    async (req, res) => {
        try {
            const { status = 'all', page = 1, limit = 20 } = req.query;
            const filter = status === 'all' ? {} : { status };
            const [items, total, grouped] = await Promise.all([
                Feedback.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
                Feedback.countDocuments(filter),
                Feedback.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
            ]);
            const counts = { new: 0, read: 0, done: 0 };
            grouped.forEach((g) => { counts[g._id] = g.n; });
            res.json({
                items: items.map((f) => ({
                    id: f._id, kind: f.kind, message: f.message, page: f.page, contact: f.contact, status: f.status, createdAt: f.createdAt,
                    user: f.userId ? { id: f.userId, name: f.userName, email: f.userEmail, plan: f.userPlan } : null,
                })),
                total, page, pages: Math.max(1, Math.ceil(total / limit)), counts,
            });
        } catch (error) {
            console.error('Admin feedback error:', error);
            res.status(500).json({ error: 'Failed to load feedback' });
        }
    }
);

router.put('/feedback/:id',
    [param('id').isMongoId(), body('status').isIn(Feedback.STATUSES)],
    handleValidation,
    async (req, res) => {
        try {
            const item = await Feedback.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true });
            if (!item) return res.status(404).json({ error: 'Feedback not found' });
            res.json({ id: item._id, status: item.status });
        } catch (error) {
            console.error('Update feedback error:', error);
            res.status(500).json({ error: 'Failed to update feedback' });
        }
    }
);

router.delete('/feedback/:id', [param('id').isMongoId()], handleValidation, async (req, res) => {
    try {
        const item = await Feedback.findByIdAndDelete(req.params.id);
        if (!item) return res.status(404).json({ error: 'Feedback not found' });
        res.json({ message: 'Deleted' });
    } catch (error) {
        console.error('Delete feedback error:', error);
        res.status(500).json({ error: 'Failed to delete feedback' });
    }
});

/**
 * GET /api/admin/users/:id/usage
 * How one person uses the app: their team, projects, the boxes they copied (from each project's copy log)
 * and the days they were active.
 */
router.get('/users/:id/usage', [param('id').isMongoId()], handleValidation, async (req, res) => {
    try {
        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).json({ error: 'User not found' });
        const org = user.organizationId ? await Organization.findById(user.organizationId).select('name ownerId members').lean() : null;
        const id = String(user._id);

        const [owned, teamProjects] = await Promise.all([
            FCRProject.find({ userId: user._id }).select('name year totalBoxes copiedCount updatedAt').sort({ updatedAt: -1 }).lean(),
            // Their copies can be in the team's projects they don't own
            FCRProject.find(org ? { organizationId: org._id } : { userId: user._id }).select('name copyLog').lean(),
        ]);

        const now = Date.now();
        const day = (t) => new Date(t).toISOString().slice(0, 10);
        const perDay = new Map();
        let total = 0; let last7 = 0; let last30 = 0; let lastCopyAt = null;
        const perProject = new Map();
        teamProjects.forEach((p) => {
            Object.values(p.copyLog || {}).forEach((entry) => {
                if (!entry || String(entry.byId) !== id || !entry.at) return;
                const at = new Date(entry.at).getTime();
                if (Number.isNaN(at)) return;
                total++;
                if (now - at <= 7 * DAY) last7++;
                if (now - at <= 30 * DAY) last30++;
                if (!lastCopyAt || at > lastCopyAt) lastCopyAt = at;
                perDay.set(day(at), (perDay.get(day(at)) || 0) + 1);
                perProject.set(p.name, (perProject.get(p.name) || 0) + 1);
            });
        });
        // The last 14 days, oldest first, including days with nothing
        const series = Array.from({ length: 14 }, (_, i) => {
            const d = day(now - (13 - i) * DAY);
            return { date: d, copied: perDay.get(d) || 0, active: (user.activeDays || []).includes(d) };
        });

        const role = org ? (String(org.ownerId) === id ? 'owner' : 'member') : null;
        res.json({
            team: org ? { name: org.name, role, members: org.members.length } : null,
            projects: {
                count: owned.length,
                boxes: owned.reduce((n, p) => n + (p.totalBoxes || 0), 0),
                copied: owned.reduce((n, p) => n + (p.copiedCount || 0), 0),
                recent: owned.slice(0, 8).map((p) => ({ id: p._id, name: p.name, year: p.year, boxes: p.totalBoxes || 0, copied: p.copiedCount || 0, updatedAt: p.updatedAt })),
            },
            copies: {
                total, last7, last30,
                lastAt: lastCopyAt ? new Date(lastCopyAt) : null,
                topProjects: [...perProject.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, copied]) => ({ name, copied })),
            },
            activity: {
                lastActiveAt: user.lastActiveAt || null,
                lastLoginAt: user.lastLoginAt || null,
                activeDays7: activeDaysSince(user, 7),
                activeDays30: activeDaysSince(user, 30),
                trackedSince: (user.activeDays || [])[0] || null,
                series,
            },
        });
    } catch (error) {
        console.error('Admin user usage error:', error);
        res.status(500).json({ error: 'Failed to load usage' });
    }
});

/**
 * PUT /api/admin/users/:id/plan
 *   { plan: '<plan key>', planExpiresAt: '2027-12-31' }  put the user on a paid plan until a date
 *   { plan: 'free' }                                      end their paid plan now
 */
router.put('/users/:id/plan',
    [
        param('id').isMongoId(),
        body('plan').matches(/^[a-z0-9-]{1,30}$/).withMessage('Choose a plan'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const plans = await getPlans();
            const plan = plans.find((p) => p.key === req.body.plan);
            if (!plan) return res.status(400).json({ error: 'Validation Error', details: [{ field: 'plan', message: 'This plan does not exist' }] });

            const user = await User.findById(req.params.id);
            if (!user) return res.status(404).json({ error: 'User not found' });

            if (plan.key === FREE_KEY) {
                user.plan = FREE_KEY;
                user.planExpiresAt = null;
            } else {
                const end = new Date(req.body.planExpiresAt);
                if (Number.isNaN(end.getTime()) || end <= new Date()) {
                    return res.status(400).json({ error: 'Validation Error', details: [{ field: 'planExpiresAt', message: 'Pick an end date in the future' }] });
                }
                end.setHours(23, 59, 59, 999); // the plan lasts to the end of that day
                user.plan = plan.key;
                user.planExpiresAt = end;
            }
            await user.save();

            console.log(`Plan of ${user.email} set to ${user.plan}${user.planExpiresAt ? ` until ${user.planExpiresAt.toISOString()}` : ''} by ${req.dbUser.email}`);
            logAdmin(req, 'user.plan', `Put ${user.email} on ${plan.name}${user.planExpiresAt ? ` until ${user.planExpiresAt.toISOString().slice(0, 10)}` : ''}`);
            res.json({ message: 'Plan updated', user: formatUser(user, plans) });
        } catch (error) {
            console.error('Admin plan update error:', error);
            res.status(500).json({ error: 'Failed to update plan' });
        }
    }
);

// ---------------------------------------------------------------------------------------------
// Account status, site switches and the activity log
// ---------------------------------------------------------------------------------------------

/**
 * PUT /api/admin/users/:id/status  { isActive: boolean }
 * Suspend (false) or reactivate (true) an account. A suspended user is signed out of everything
 * and can't use the app; their projects are kept. Admins can't be suspended, and nobody can suspend themselves.
 */
router.put('/users/:id/status',
    [param('id').isMongoId(), body('isActive').isBoolean().toBoolean()],
    handleValidation,
    async (req, res) => {
        try {
            const user = await User.findById(req.params.id);
            if (!user) return res.status(404).json({ error: 'User not found' });
            if (String(user._id) === String(req.dbUser._id)) {
                return res.status(400).json({ error: 'You can’t suspend your own account.' });
            }
            if (isAdminUser(user)) {
                return res.status(400).json({ error: 'Admins can’t be suspended. Remove them from the admin list first.' });
            }
            user.isActive = req.body.isActive;
            await user.save();
            logAdmin(req, req.body.isActive ? 'user.activate' : 'user.suspend', `${req.body.isActive ? 'Reactivated' : 'Suspended'} ${user.email}`);
            res.json({ message: req.body.isActive ? 'Account reactivated' : 'Account suspended', user: formatUser(user, await getPlans()) });
        } catch (error) {
            console.error('Admin user status error:', error);
            res.status(500).json({ error: 'Failed to change the account status' });
        }
    }
);

/**
 * GET /api/admin/users/:id/projects   the projects this person can open: their own and their team's, newest first
 * GET /api/admin/projects/:id         one project, read-only (admins can look, not change). Each look is logged.
 */
router.get('/users/:id/projects', [param('id').isMongoId()], handleValidation, async (req, res) => {
    try {
        const user = await User.findById(req.params.id).select('organizationId name email');
        if (!user) return res.status(404).json({ error: 'User not found' });
        const filter = user.organizationId ? { $or: [{ userId: user._id }, { organizationId: user.organizationId }] } : { userId: user._id };
        const projects = await FCRProject.find(filter)
            .select('name year totalBoxes copiedCount isArchived updatedAt userId')
            .populate('userId', 'name')
            .sort({ updatedAt: -1 })
            .limit(100)
            .lean();
        res.json({
            projects: projects.map((p) => ({
                id: p._id, name: p.name, year: p.year, boxes: p.totalBoxes || 0, copied: p.copiedCount || 0, archived: Boolean(p.isArchived),
                owner: p.userId?.name || '', own: String(p.userId?._id) === String(user._id), updatedAt: p.updatedAt,
            })),
        });
    } catch (error) {
        console.error('Admin user projects error:', error);
        res.status(500).json({ error: 'Failed to load the projects' });
    }
});

router.get('/projects/:id', [param('id').isMongoId()], handleValidation, async (req, res) => {
    try {
        const p = await FCRProject.findById(req.params.id).populate('userId', 'name email').lean();
        if (!p) return res.status(404).json({ error: 'Project not found' });
        logAdmin(req, 'project.view', `Opened the project “${p.name}” (${p.year}) of ${p.userId?.email || 'an unknown owner'} (read-only)`);
        const copied = p.copiedBoxes || {};
        const log = p.copyLog || {};
        res.json({
            project: {
                id: p._id, name: p.name, year: p.year, description: p.description || '', archived: Boolean(p.isArchived),
                template: p.fcrTemplateName || null, updatedAt: p.updatedAt, createdAt: p.createdAt,
                owner: p.userId ? { name: p.userId.name, email: p.userId.email } : null,
                boxes: (p.processedData || []).map((b) => ({
                    id: b.id, index: b.index, invoiceNo: b.invoiceNo, poNumbers: b.poNumbers, goods: b.goods, text: b.formattedText,
                    edited: Boolean(b.edited), copied: Boolean(copied[b.id]),
                    copiedBy: log[b.id]?.by || null, copiedAt: log[b.id]?.at || null,
                    note: b.note?.text || null,
                })),
            },
        });
    } catch (error) {
        console.error('Admin project view error:', error);
        res.status(500).json({ error: 'Failed to load the project' });
    }
});

/**
 * PUT /api/admin/users/:id/limits  { maxProjects: number | 'unlimited' | null, maxMembers: number | null }
 * Give one person more (or fewer) projects or team members than their plan, e.g. for a pilot user.
 * null = follow the plan again. The plan itself, and everyone else, are unchanged.
 */
router.put('/users/:id/limits',
    [
        param('id').isMongoId(),
        body('maxProjects').custom((v) => v === null || v === 'unlimited' || (Number.isInteger(v) && v >= 0 && v <= 10000))
            .withMessage('Projects must be a whole number from 0 to 10000, "unlimited", or empty to follow the plan'),
        body('maxMembers').custom((v) => v === null || (Number.isInteger(v) && v >= 1 && v <= 100))
            .withMessage('Team members must be a whole number from 1 to 100, or empty to follow the plan'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await User.findById(req.params.id);
            if (!user) return res.status(404).json({ error: 'User not found' });
            const projects = req.body.maxProjects === 'unlimited' ? -1 : req.body.maxProjects;
            user.limitOverrides = { maxProjects: projects, maxMembers: req.body.maxMembers };
            await user.save();
            const word = (v) => (v === null ? 'plan limit' : v === -1 ? 'unlimited' : v);
            logAdmin(req, 'user.limits', `Set limits for ${user.email}: projects ${word(projects)}, team members ${word(req.body.maxMembers)}`);
            res.json({ message: 'Limits saved', user: formatUser(user, await getPlans()) });
        } catch (error) {
            console.error('Admin user limits error:', error);
            res.status(500).json({ error: 'Failed to save the limits' });
        }
    }
);

/** GET /api/admin/site -> { signupsOpen, announcement: { enabled, text, tone }, updatedAt, updatedBy } */
router.get('/site', async (req, res) => {
    res.json(await getSiteConfig());
});

/**
 * PUT /api/admin/site  { signupsOpen, announcement: { enabled, text, tone }, porcelainTexts?: { normal, recycled, mixed } }
 * Closing sign-ups stops new accounts only; people already registered, and admins, can still sign in.
 */
router.put('/site',
    [
        body('signupsOpen').isBoolean().toBoolean(),
        body('announcement.enabled').isBoolean().toBoolean(),
        body('announcement.text').optional({ nullable: true }).isString().trim().isLength({ max: 300 })
            .withMessage('The announcement can be up to 300 letters'),
        body('announcement.tone').isIn(TONES),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const text = String(req.body.announcement.text || '').trim();
            if (req.body.announcement.enabled && !text) {
                return res.status(400).json({ error: 'Validation Error', details: [{ field: 'announcement.text', message: 'Write the announcement, or turn it off' }] });
            }
            const before = await getSiteConfig();
            // Left as it is when the form doesn't send the porcelain lines
            let porcelainTexts = before.porcelainTexts;
            if (req.body.porcelainTexts !== undefined) {
                const cleaned = cleanPorcelainTexts(req.body.porcelainTexts);
                if (cleaned.error) return res.status(400).json({ error: 'Validation Error', details: [{ field: 'porcelainTexts', message: cleaned.error }] });
                porcelainTexts = cleaned.texts;
            }
            const site = await saveSiteConfig(
                { signupsOpen: req.body.signupsOpen, announcement: { enabled: req.body.announcement.enabled, text, tone: req.body.announcement.tone }, porcelainTexts },
                req.dbUser.name || req.dbUser.email
            );
            if (before.signupsOpen !== site.signupsOpen) logAdmin(req, 'site.signups', site.signupsOpen ? 'Opened new sign-ups' : 'Closed new sign-ups');
            if (JSON.stringify(before.porcelainTexts) !== JSON.stringify(site.porcelainTexts)) logAdmin(req, 'site.porcelain', 'Changed the default porcelain lines');
            if (before.announcement.enabled !== site.announcement.enabled || before.announcement.text !== site.announcement.text) {
                logAdmin(req, 'site.announcement', site.announcement.enabled ? `Showed the announcement: “${site.announcement.text.slice(0, 120)}”` : 'Hid the announcement');
            }
            res.json({ message: 'Site settings saved', site });
        } catch (error) {
            console.error('Save site settings error:', error);
            res.status(500).json({ error: 'Failed to save the site settings' });
        }
    }
);

/** GET /api/admin/activity?page&limit  what admins changed, newest first */
router.get('/activity', pageParams, handleValidation, async (req, res) => {
    try {
        const { page = 1, limit = 30 } = req.query;
        const [entries, total] = await Promise.all([
            AdminLog.find({}).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            AdminLog.countDocuments({}),
        ]);
        res.json({
            entries: entries.map((e) => ({
                id: e._id, action: e.action, summary: e.summary, adminName: e.adminName, adminEmail: e.adminEmail, createdAt: e.createdAt,
            })),
            total, page, pages: Math.max(1, Math.ceil(total / limit)),
        });
    } catch (error) {
        console.error('Admin activity error:', error);
        res.status(500).json({ error: 'Failed to load the activity' });
    }
});

/**
 * GET /api/admin/errors?page&limit    errors from the server and browsers, most recent first
 * DELETE /api/admin/errors            clear them all
 * DELETE /api/admin/errors/:id        clear one
 */
router.get('/errors', pageParams, handleValidation, async (req, res) => {
    try {
        const { page = 1, limit = 20 } = req.query;
        const [items, total, last24h] = await Promise.all([
            ErrorLog.find({}).sort({ lastAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
            ErrorLog.countDocuments({}),
            ErrorLog.countDocuments({ lastAt: { $gte: new Date(Date.now() - DAY) } }),
        ]);
        res.json({
            items: items.map((e) => ({
                id: e._id, source: e.source, message: e.message, stack: e.stack, where: e.where, status: e.status, count: e.count,
                userEmail: e.userEmail, userAgent: e.userAgent, firstAt: e.firstAt, lastAt: e.lastAt,
            })),
            total, last24h, page, pages: Math.max(1, Math.ceil(total / limit)),
        });
    } catch (error) {
        console.error('Admin errors error:', error);
        res.status(500).json({ error: 'Failed to load the error log' });
    }
});

router.delete('/errors', async (req, res) => {
    try {
        const { deletedCount } = await ErrorLog.deleteMany({});
        logAdmin(req, 'errors.clear', `Cleared the error log (${deletedCount} entries)`);
        res.json({ message: 'Cleared', deleted: deletedCount });
    } catch (error) {
        console.error('Clear errors error:', error);
        res.status(500).json({ error: 'Failed to clear the error log' });
    }
});

router.delete('/errors/:id', [param('id').isMongoId()], handleValidation, async (req, res) => {
    try {
        await ErrorLog.findByIdAndDelete(req.params.id);
        res.json({ message: 'Deleted' });
    } catch (error) {
        console.error('Delete error entry error:', error);
        res.status(500).json({ error: 'Failed to delete the entry' });
    }
});

// ---------------------------------------------------------------------------------------------
// Plans
// ---------------------------------------------------------------------------------------------

const slugify = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);

const whole = (v) => (typeof v === 'number' || (typeof v === 'string' && v.trim() !== '')) && Number.isInteger(Number(v)) ? Number(v) : null;

/**
 * Check a plan from the admin form.
 * @param {object} raw
 * @param {{ isFree: boolean }} opts - the free plan always costs nothing and never ends
 * @returns {{ plan: object } | { error: string, field: string }}
 */
const cleanPlan = (raw, { isFree }) => {
    const bad = (field, error) => ({ field, error });
    const name = String(raw?.name ?? '').trim().replace(/\s+/g, ' ');
    if (!name || name.length > 40) return bad('name', 'Give the plan a name (up to 40 letters)');
    const description = String(raw.description ?? '').trim().slice(0, 200);

    let priceBdt = 0;
    let durationDays = 0;
    if (!isFree) {
        priceBdt = whole(raw.priceBdt);
        if (priceBdt === null || priceBdt < 1 || priceBdt > 1000000) return bad('priceBdt', 'Price must be a whole number of taka, from 1 to 1,000,000');
        durationDays = whole(raw.durationDays);
        if (durationDays === null || durationDays < 1 || durationDays > 3650) return bad('durationDays', 'Length must be from 1 to 3650 days');
    }

    let maxProjects = null; // blank = unlimited
    if (raw.maxProjects !== null && raw.maxProjects !== undefined && raw.maxProjects !== '') {
        maxProjects = whole(raw.maxProjects);
        if (maxProjects === null || maxProjects < 1 || maxProjects > 1000000) return bad('maxProjects', 'Projects must be a whole number from 1, or blank for unlimited');
    }
    const maxMembers = whole(raw.maxMembers);
    if (maxMembers === null || maxMembers < 1 || maxMembers > 50) return bad('maxMembers', 'Team size must be from 1 to 50 people');

    if (raw.perks !== undefined && !Array.isArray(raw.perks)) return bad('perks', 'Perks must be a list');
    const perks = (raw.perks || []).map((x) => String(x ?? '').trim().replace(/\s+/g, ' ')).filter(Boolean);
    if (perks.length > MAX_PERKS) return bad('perks', `Add at most ${MAX_PERKS} perks`);
    if (perks.some((x) => x.length > 80)) return bad('perks', 'Each perk can be up to 80 letters');

    // Left alone unless sent: the order is changed with PUT /plans/order (new plans go last)
    let sortOrder;
    if (raw.sortOrder !== undefined && raw.sortOrder !== '') {
        sortOrder = whole(raw.sortOrder);
        if (sortOrder === null || sortOrder < -1000 || sortOrder > 100000) return bad('sortOrder', 'Order must be a whole number');
    }

    return {
        plan: {
            name,
            description,
            priceBdt,
            durationDays,
            maxProjects,
            maxMembers,
            features: {
                customFormats: raw.features?.customFormats !== false,
                companyDetails: raw.features?.companyDetails !== false,
            },
            perks,
            enabled: isFree ? true : raw.enabled !== false,
            popular: isFree ? false : Boolean(raw.popular),
            ...(sortOrder === undefined ? {} : { sortOrder }),
        },
    };
};

/** The admin's view of a plan: everything, plus how many people use it */
const adminPlan = (p, users = 0, earned = null) => ({
    ...publicPlan(p),
    enabled: p.enabled,
    sortOrder: p.sortOrder,
    users,
    revenue: earned?.total || 0,
    payments: earned?.count || 0,
    updatedAt: p.updatedAt,
    updatedBy: p.updatedBy,
});

const planCounts = async (plans) => {
    const now = new Date();
    const [byPlan, earned] = await Promise.all([
        User.aggregate([{ $group: { _id: { plan: '$plan', live: { $gt: ['$planExpiresAt', now] } }, n: { $sum: 1 } } }]),
        Payment.aggregate([{ $match: { status: 'approved' } }, { $group: { _id: '$plan', total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    ]);
    const counts = Object.fromEntries(plans.map((p) => [p.key, 0]));
    for (const row of byPlan) {
        const plan = plans.find((p) => p.key === row._id.plan);
        const holds = plan && plan.key !== FREE_KEY && (plan.durationDays === 0 || row._id.live);
        counts[holds ? plan.key : FREE_KEY] += row.n;
    }
    return { counts, earned: Object.fromEntries(earned.map((r) => [r._id, r])) };
};

/** Only one plan carries the "Most popular" tag */
const clearOtherPopular = (key) => Plan.updateMany({ key: { $ne: key }, popular: true }, { $set: { popular: false } });

/**
 * GET /api/admin/plans  every plan, with how many users hold it and what it has earned
 */
router.get('/plans', async (req, res) => {
    try {
        const plans = await getPlans();
        const { counts, earned } = await planCounts(plans);
        res.json({ plans: plans.map((p) => adminPlan(p, counts[p.key], earned[p.key])), maxPlans: MAX_PLANS });
    } catch (error) {
        console.error('Admin plans error:', error);
        res.status(500).json({ error: 'Failed to load plans' });
    }
});

/**
 * POST /api/admin/plans  { key?, name, description, priceBdt, durationDays, maxProjects, maxMembers,
 *   features: { customFormats, companyDetails }, perks: [], enabled, popular, sortOrder }
 */
router.post('/plans', async (req, res) => {
    try {
        const plans = await getPlans();
        if (plans.length >= MAX_PLANS) {
            return res.status(400).json({ error: `You can have up to ${MAX_PLANS} plans. Delete one first.` });
        }
        const result = cleanPlan(req.body, { isFree: false });
        if (result.error) return res.status(400).json({ error: 'Validation Error', details: [{ field: result.field, message: result.error }] });

        let key = String(req.body.key || '').trim().toLowerCase() || slugify(result.plan.name);
        if (!/^[a-z0-9][a-z0-9-]{1,29}$/.test(key)) key = slugify(result.plan.name);
        if (!/^[a-z0-9][a-z0-9-]{1,29}$/.test(key)) {
            return res.status(400).json({ error: 'Validation Error', details: [{ field: 'name', message: 'Use letters or numbers in the name' }] });
        }
        if (key === FREE_KEY || plans.some((p) => p.key === key)) {
            return res.status(409).json({ error: 'Validation Error', details: [{ field: 'name', message: 'A plan with this name already exists' }] });
        }

        const last = plans.reduce((max, p) => Math.max(max, p.sortOrder || 0), 0);
        const created = await Plan.create({ sortOrder: last + 10, ...result.plan, key, updatedBy: req.dbUser.name || req.dbUser.email });
        if (created.popular) await clearOtherPopular(key);
        invalidatePlans();
        console.log(`Plan ${key} created by ${req.dbUser.email}`);
        logAdmin(req, 'plan.create', `Added the ${created.name} plan (৳${created.priceBdt}, ${created.durationDays} days)`);
        res.status(201).json({ message: 'Plan created', plan: adminPlan(created.toObject()) });
    } catch (error) {
        if (error.code === 11000) return res.status(409).json({ error: 'A plan with this name already exists' });
        console.error('Create plan error:', error);
        res.status(500).json({ error: 'Failed to create plan' });
    }
});

/**
 * PUT /api/admin/plans/order  { keys: ['free', 'yearly', …] }  the left-to-right order customers see.
 * Must list every plan once.
 */
router.put('/plans/order', [body('keys').isArray({ min: 1, max: MAX_PLANS }), body('keys.*').isString()], handleValidation, async (req, res) => {
    try {
        const plans = await getPlans();
        const keys = req.body.keys;
        const same = keys.length === plans.length && new Set(keys).size === keys.length && keys.every((k) => plans.some((p) => p.key === k));
        if (!same) return res.status(400).json({ error: 'The list must have every plan once. Refresh and try again.' });
        await Plan.bulkWrite(keys.map((key, i) => ({ updateOne: { filter: { key }, update: { $set: { sortOrder: i * 10 } } } })));
        invalidatePlans();
        console.log(`Plan order changed by ${req.dbUser.email}: ${keys.join(', ')}`);
        logAdmin(req, 'plan.order', `Set the plan order: ${keys.map((k) => plans.find((p) => p.key === k).name).join(' → ')}`);
        const fresh = await getPlans();
        const { counts, earned } = await planCounts(fresh);
        res.json({ message: 'Order saved', plans: fresh.map((p) => adminPlan(p, counts[p.key], earned[p.key])) });
    } catch (error) {
        console.error('Plan order error:', error);
        res.status(500).json({ error: 'Failed to save the order' });
    }
});

/**
 * PUT /api/admin/plans/:key  the same fields; the key never changes.
 * Paying customers keep what they paid for: payments already reported keep their price and length.
 */
router.put('/plans/:key', [param('key').matches(/^[a-z0-9-]{1,30}$/)], handleValidation, async (req, res) => {
    try {
        const existing = await Plan.findOne({ key: req.params.key });
        if (!existing) return res.status(404).json({ error: 'Plan not found' });

        const result = cleanPlan(req.body, { isFree: existing.key === FREE_KEY });
        if (result.error) return res.status(400).json({ error: 'Validation Error', details: [{ field: result.field, message: result.error }] });

        // The length and price only apply to new payments; people already on the plan keep their end date
        existing.set({ ...result.plan, updatedBy: req.dbUser.name || req.dbUser.email });
        await existing.save();
        if (existing.popular) await clearOtherPopular(existing.key);
        invalidatePlans();
        console.log(`Plan ${existing.key} changed by ${req.dbUser.email}`);
        logAdmin(req, 'plan.update', `Changed the ${existing.name} plan (৳${existing.priceBdt}, ${existing.maxProjects ?? 'unlimited'} projects, ${existing.maxMembers} members${existing.enabled ? '' : ', off sale'})`);
        const plans = await getPlans();
        const { counts, earned } = await planCounts(plans);
        res.json({ message: 'Plan saved', plan: adminPlan(plans.find((p) => p.key === existing.key), counts[existing.key], earned[existing.key]) });
    } catch (error) {
        console.error('Save plan error:', error);
        res.status(500).json({ error: 'Failed to save plan' });
    }
});

/**
 * DELETE /api/admin/plans/:key
 * Not the free plan, and not while someone is on it or has a payment waiting for it. Turn it off instead.
 */
router.delete('/plans/:key', [param('key').matches(/^[a-z0-9-]{1,30}$/)], handleValidation, async (req, res) => {
    try {
        const key = req.params.key;
        if (key === FREE_KEY) return res.status(400).json({ error: 'The Free plan can’t be deleted. You can change its limits.' });
        const plans = await getPlans();
        const plan = plans.find((p) => p.key === key);
        if (!plan) return res.status(404).json({ error: 'Plan not found' });

        const { counts } = await planCounts(plans);
        if (counts[key] > 0) {
            return res.status(409).json({
                error: `${counts[key]} ${counts[key] === 1 ? 'user is' : 'users are'} on this plan. Turn it off to stop new sales, or move them to another plan first.`,
            });
        }
        const waiting = await Payment.countDocuments({ plan: key, status: 'pending' });
        if (waiting > 0) {
            return res.status(409).json({ error: `${waiting} ${waiting === 1 ? 'payment is' : 'payments are'} waiting for this plan. Check them first.` });
        }
        await Plan.deleteOne({ key });
        invalidatePlans();
        console.log(`Plan ${key} deleted by ${req.dbUser.email}`);
        logAdmin(req, 'plan.delete', `Deleted the ${plan.name} plan`);
        res.json({ message: 'Plan deleted' });
    } catch (error) {
        console.error('Delete plan error:', error);
        res.status(500).json({ error: 'Failed to delete plan' });
    }
});

/**
 * GET /api/admin/unowned-projects
 * Projects nobody owns, newest change first, without their boxes.
 */
router.get('/unowned-projects', async (req, res) => {
    try {
        const projects = await FCRProject.aggregate([
            { $match: UNOWNED },
            { $sort: { updatedAt: -1 } },
            { $limit: 500 },
            {
                $project: {
                    name: 1,
                    year: 1,
                    createdAt: 1,
                    updatedAt: 1,
                    boxes: { $size: { $ifNull: ['$processedData', []] } },
                    copied: { $size: { $objectToArray: { $ifNull: ['$copiedBoxes', {}] } } },
                },
            },
        ]);
        res.json({
            projects: projects.map((p) => ({
                id: p._id,
                name: p.name,
                year: p.year,
                boxes: p.boxes,
                copied: p.copied,
                createdAt: p.createdAt,
                updatedAt: p.updatedAt,
            })),
        });
    } catch (error) {
        console.error('Unowned projects error:', error);
        res.status(500).json({ error: 'Failed to load projects with no owner' });
    }
});

/**
 * POST /api/admin/unowned-projects/assign  { projectIds: string[], userId }
 * Gives the projects to the user (and their team). If they already have a project with the
 * same name and year, the old one gets " (2)", " (3)"… added to its name.
 */
router.post('/unowned-projects/assign',
    [
        body('projectIds').isArray({ min: 1, max: 500 }).withMessage('Choose at least one project'),
        body('projectIds.*').isMongoId(),
        body('userId').isMongoId().withMessage('Choose who gets the projects'),
    ],
    handleValidation,
    async (req, res) => {
        try {
            const user = await User.findById(req.body.userId);
            if (!user) return res.status(404).json({ error: 'User not found' });

            const projects = await FCRProject.find({ _id: { $in: req.body.projectIds }, ...UNOWNED });
            const taken = new Set(
                (await FCRProject.find({ userId: user._id }).select('name year').lean())
                    .map((p) => `${p.year}::${p.name.toLowerCase()}`)
            );

            const assigned = [];
            for (const project of projects) {
                const original = project.name;
                let name = original;
                for (let n = 2; taken.has(`${project.year}::${name.toLowerCase()}`); n += 1) {
                    name = `${original} (${n})`.slice(0, 100);
                }
                taken.add(`${project.year}::${name.toLowerCase()}`);

                project.name = name;
                project.userId = user._id;
                project.organizationId = user.organizationId || null;
                if (project.isArchived === undefined) project.isArchived = false;
                await project.save(); // also fills in the box counts old projects lack
                assigned.push({ id: project._id, name, renamedFrom: name === original ? null : original });
            }

            if (assigned.length) {
                await User.updateOne({ _id: user._id }, { $inc: { projectCount: assigned.length } });
            }
            console.log(`${req.dbUser.email} gave ${assigned.length} unowned projects to ${user.email}`);
            logAdmin(req, 'projects.assign', `Gave ${assigned.length} old ${assigned.length === 1 ? 'project' : 'projects'} to ${user.email}`);
            res.json({
                assigned,
                // Already taken by someone else, or deleted, since the list was loaded
                skipped: req.body.projectIds.length - assigned.length,
                user: { id: user._id, name: user.name, email: user.email },
            });
        } catch (error) {
            console.error('Assign projects error:', error);
            res.status(500).json({ error: 'Failed to give the projects to this user' });
        }
    }
);

module.exports = router;
