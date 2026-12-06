// src/pages/Admin/adminFormat.js - small display helpers shared by the admin pages
export const DAY_MS = 24 * 60 * 60 * 1000;

export const fmtDate = (d) =>
    d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const fmtDateTime = (d) =>
    d
        ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
        : '—';

export const timeAgo = (d) => {
    if (!d) return 'never';
    const mins = Math.round((Date.now() - new Date(d)) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} h ago`;
    const days = Math.round(hours / 24);
    return days < 31 ? `${days} d ago` : fmtDate(d);
};

export const daysLeft = (d) => Math.max(0, Math.ceil((new Date(d) - Date.now()) / DAY_MS));

/** YYYY-MM-DD in local time, for <input type="date"> */
export const toDateInput = (d) => {
    const x = new Date(d);
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

/**
 * When a plan would end if `days` are added now. Time left only counts when the user is already on
 * the same plan (planKey); a different plan starts today.
 */
export const nextExpiry = (user, days = 365, planKey = user?.plan) => {
    const active = user?.isPaidPlan && user.plan === planKey && user.planExpiresAt && new Date(user.planExpiresAt) > new Date();
    const start = active ? new Date(user.planExpiresAt).getTime() : Date.now();
    return new Date(start + days * DAY_MS);
};
