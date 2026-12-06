// config/plans.js - the pricing plans: read them (cached), start with a Free and a Pro plan,
// and work out what a given user's plan lets them do.
const Plan = require('../models/Plan');
const { getBillingConfig } = require('./billing');

const FREE_KEY = 'free';
const MAX_PLANS = 12;
const MAX_PERKS = 8;
const CACHE_MS = 30 * 1000;
const DAY = 24 * 60 * 60 * 1000;

let cache = null;

const invalidatePlans = () => {
    cache = null;
};

/** The two plans the site starts with. Pro keeps the price an admin set before plans existed. */
const seedPlans = async () => {
    const billing = await getBillingConfig().catch(() => null);
    const proPrice = billing?.proYearlyPriceBdt || 5000;
    const base = [
        {
            key: FREE_KEY, name: 'Free', description: 'Try FCRDEMCO with a couple of projects.',
            priceBdt: 0, durationDays: 0, maxProjects: 2, maxMembers: 2, sortOrder: 0,
            perks: ['All export formats'],
        },
        {
            key: 'yearly', name: 'Pro', description: 'Unlimited projects for your whole team.',
            priceBdt: proPrice, durationDays: billing?.proDays || 365, maxProjects: null, maxMembers: 2, sortOrder: 10, popular: true,
            perks: ['All export formats', 'Priority help'],
        },
    ];
    // $setOnInsert: running this twice, or on two servers, never overwrites an edit
    await Plan.bulkWrite(base.map((p) => ({ updateOne: { filter: { key: p.key }, update: { $setOnInsert: p }, upsert: true } })));
};

/**
 * All plans, cheapest first (by sortOrder, then price).
 * @returns {Promise<object[]>} lean plan objects
 */
const getPlans = async () => {
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
    let plans = await Plan.find({}).lean();
    if (!plans.some((p) => p.key === FREE_KEY)) {
        await seedPlans();
        plans = await Plan.find({}).lean();
    }
    plans.sort((a, b) => a.sortOrder - b.sortOrder || a.priceBdt - b.priceBdt);
    cache = { at: Date.now(), value: plans };
    return plans;
};

const getPlan = async (key) => (await getPlans()).find((p) => p.key === key) || null;

/**
 * The plan a user is on right now, given the plan list. A paid plan that ran out, or was deleted, counts as Free.
 * @returns {{ plan: object, expired: boolean, expiresAt: Date|null }}
 */
const resolvePlan = (user, plans) => {
    const free = plans.find((p) => p.key === FREE_KEY);
    const own = plans.find((p) => p.key === user.plan);
    if (!own || own.key === FREE_KEY) return { plan: free, expired: false, expiresAt: null };
    if (own.durationDays === 0) return { plan: own, expired: false, expiresAt: null };
    const live = user.planExpiresAt && new Date(user.planExpiresAt) > new Date();
    return live
        ? { plan: own, expired: false, expiresAt: user.planExpiresAt }
        : { plan: free, expired: true, expiresAt: user.planExpiresAt || null };
};

const planOfUser = async (user) => resolvePlan(user, await getPlans());

/** The plan's limits with an admin's per-user overrides applied: { maxProjects (null = unlimited), maxMembers, overridden } */
const effectiveLimits = (plan, user) => {
    const o = user?.limitOverrides || {};
    const hasProjects = typeof o.maxProjects === 'number';
    const hasMembers = typeof o.maxMembers === 'number';
    return {
        maxProjects: hasProjects ? (o.maxProjects < 0 ? null : o.maxProjects) : plan.maxProjects ?? null,
        maxMembers: hasMembers ? o.maxMembers : plan.maxMembers,
        overridden: { maxProjects: hasProjects, maxMembers: hasMembers },
    };
};

/** What a user may do, in one object */
const accessOfUser = async (user) => {
    const plans = await getPlans();
    const { plan, expired, expiresAt } = resolvePlan(user, plans);
    return {
        expiredPlanName: expired ? plans.find((p) => p.key === user.plan)?.name || user.plan : null,
        plan,
        planKey: plan.key,
        planName: plan.name,
        isPaid: plan.key !== FREE_KEY,
        expired,
        expiresAt,
        ...effectiveLimits(plan, user),
        features: { customFormats: plan.features?.customFormats !== false, companyDetails: plan.features?.companyDetails !== false },
    };
};

/** What a team may do: it follows the plan of the team's owner */
const accessOfOrgOwner = async (ownerId) => {
    const User = require('../models/User'); // loaded here to keep the module graph simple
    const owner = ownerId ? await User.findById(ownerId).select('plan planExpiresAt limitOverrides').lean() : null;
    return accessOfUser(owner || { plan: FREE_KEY });
};

/** Fields every customer may see */
const publicPlan = (p) => ({
    key: p.key,
    name: p.name,
    description: p.description || '',
    priceBdt: p.priceBdt,
    durationDays: p.durationDays,
    maxProjects: p.maxProjects ?? null,
    maxMembers: p.maxMembers,
    features: { customFormats: p.features?.customFormats !== false, companyDetails: p.features?.companyDetails !== false },
    perks: p.perks || [],
    popular: Boolean(p.popular),
    isFree: p.key === FREE_KEY,
});

/** When a payment for this plan would end, given the user's current plan (same plan stacks) */
const grantEnd = (user, access, plan) => {
    const stacks = access.planKey === plan.key && access.expiresAt && new Date(access.expiresAt) > new Date();
    const start = stacks ? new Date(access.expiresAt).getTime() : Date.now();
    return new Date(start + plan.durationDays * DAY);
};

module.exports = {
    FREE_KEY, MAX_PLANS, MAX_PERKS,
    getPlans, getPlan, invalidatePlans, resolvePlan, effectiveLimits, planOfUser, accessOfUser, accessOfOrgOwner, publicPlan, grantEnd,
};
