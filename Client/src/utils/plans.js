// src/utils/plans.js - how a pricing plan reads: its length, limits and bullet list

/** 365 -> "1 year", 90 -> "3 months", 45 -> "45 days", 0 -> "no end" */
export const durationLabel = (days) => {
    if (!days) return 'no end';
    if (days % 365 === 0) return days === 365 ? '1 year' : `${days / 365} years`;
    if (days % 30 === 0) return days === 30 ? '1 month' : `${days / 30} months`;
    return `${days} ${days === 1 ? 'day' : 'days'}`;
};

/** "per year", "per month", "per 45 days": for a price tag */
export const periodLabel = (days) => {
    if (!days) return 'forever';
    if (days === 365) return 'per year';
    if (days === 30) return 'per month';
    return `for ${durationLabel(days)}`;
};

export const projectsLabel = (max) => (max === null || max === undefined ? 'Unlimited projects' : `${max} ${max === 1 ? 'project' : 'projects'}`);

export const membersLabel = (max) => `${max} team ${max === 1 ? 'member' : 'members'}`;

/** The plan's limits and switches first, then the admin's own bullet points */
export const planBullets = (plan) => [
    projectsLabel(plan.maxProjects),
    membersLabel(plan.maxMembers),
    plan.features?.customFormats ? 'Custom FCR formats' : null,
    plan.features?.companyDetails ? 'Company details on exports' : null,
    ...(plan.perks || []),
].filter(Boolean);
