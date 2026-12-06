// src/utils/api.js - Centralized API client with auth headers
import { getIdToken } from '../config/firebase';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

/**
 * Authenticated fetch wrapper.
 * Automatically attaches Firebase ID token to Authorization header.
 */
async function apiFetch(endpoint, options = {}) {
    const token = await getIdToken();

    const headers = {
        'Content-Type': 'application/json',
        ...options.headers,
    };

    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const url = `${API_BASE}${endpoint}`;

    try {
        const response = await fetch(url, {
            ...options,
            headers,
        });

        // Handle common error statuses
        if (response.status === 401) {
            // Token expired or invalid — could trigger re-auth
            const error = await response.json().catch(() => ({ message: 'Unauthorized' }));
            throw new ApiError(401, error.message || 'Session expired. Please sign in again.', error);
        }

        if (response.status === 403) {
            const error = await response.json().catch(() => ({ message: 'Forbidden' }));
            throw new ApiError(403, error.message || error.error || 'You don\'t have permission to do this.', error);
        }

        if (response.status === 429) {
            throw new ApiError(429, 'Too many requests. Please wait a moment and try again.');
        }

        if (!response.ok) {
            const error = await response.json().catch(() => ({ message: 'Request failed' }));
            // Validation errors carry the useful text in details[0].message
            throw new ApiError(response.status, error.message || error.details?.[0]?.message || error.error || 'Request failed', error);
        }

        return await response.json();
    } catch (error) {
        if (error instanceof ApiError) throw error;

        // Network error
        throw new ApiError(0, 'Network error. Please check your connection and try again.');
    }
}

/**
 * Custom API Error class
 */
class ApiError extends Error {
    constructor(status, message, data = null) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.data = data;
    }
}

// ===========================================
// AUTH API
// ===========================================

export const authApi = {
    register: (data = {}) =>
        apiFetch('/auth/register', { method: 'POST', body: JSON.stringify(data) }),

    getProfile: () =>
        apiFetch('/auth/me'),

    updateProfile: (data) =>
        apiFetch('/auth/me', { method: 'PUT', body: JSON.stringify(data) }),
};

// ===========================================
// PROJECTS API
// ===========================================

export const projectsApi = {
    getAll: (params = {}) => {
        const searchParams = new URLSearchParams();
        if (params.page) searchParams.set('page', params.page);
        if (params.limit) searchParams.set('limit', params.limit);
        if (params.sort) searchParams.set('sort', params.sort);
        if (params.order) searchParams.set('order', params.order);
        if (params.archived !== undefined) searchParams.set('archived', params.archived);

        const query = searchParams.toString();
        return apiFetch(`/projects${query ? `?${query}` : ''}`);
    },

    getById: (id) =>
        apiFetch(`/projects/${id}`),

    // Find boxes by invoice, PO, LC, EXP serial, goods or description across all projects
    search: (q, limit = 30) =>
        apiFetch(`/projects/search?q=${encodeURIComponent(q)}&limit=${limit}`),

    // Which invoice numbers are already in a saved project? Returns { matches }.
    invoiceLookup: (invoiceNos, excludeProjectId = null) =>
        apiFetch('/projects/invoice-lookup', {
            method: 'POST',
            body: JSON.stringify({ invoiceNos, excludeProjectId }),
        }),

    create: (data) =>
        apiFetch('/projects', { method: 'POST', body: JSON.stringify(data) }),

    update: (id, data) =>
        apiFetch(`/projects/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    // Edit one box's text: { text } or { restore: true }. Returns { box }.
    updateBox: (id, boxId, data) =>
        apiFetch(`/projects/${id}/boxes/${encodeURIComponent(boxId)}`, {
            method: 'PUT',
            body: JSON.stringify(data),
        }),

    // Pin a note to a box for the team; empty text removes it. Returns { note }.
    updateBoxNote: (id, boxId, text) =>
        apiFetch(`/projects/${id}/boxes/${encodeURIComponent(boxId)}/note`, {
            method: 'PUT',
            body: JSON.stringify({ text }),
        }),

    // Copies today / last 7 days, per person, and the latest ones: { totals, people, recent }
    activity: (todayStart) =>
        apiFetch(`/projects/activity?todayStart=${encodeURIComponent(todayStart)}`),

    // Which boxes are copied and by whom, and the boxes' notes: { copiedBoxes, copyLog, notes }
    getCopyStatus: (id) => apiFetch(`/projects/${id}/copy-status`),

    updateCopyStatus: (id, boxId, isCopied) =>
        apiFetch(`/projects/${id}/copy-status`, {
            method: 'PUT',
            body: JSON.stringify({ boxId, isCopied }),
        }),

    delete: (id) =>
        apiFetch(`/projects/${id}`, { method: 'DELETE' }),

    // Archive finished projects, or bring them back. Returns { updated, archived }.
    archive: (projectIds, archived = true) =>
        apiFetch('/projects/archive', { method: 'POST', body: JSON.stringify({ projectIds, archived }) }),
};

// ===========================================
// ORGANIZATIONS API
// ===========================================

export const organizationsApi = {
    getMine: () =>
        apiFetch('/organizations/mine'),

    updateMine: (data) =>
        apiFetch('/organizations/mine', { method: 'PUT', body: JSON.stringify(data) }),

    inviteMember: (email) =>
        apiFetch('/organizations/invite', { method: 'POST', body: JSON.stringify({ email }) }),

    acceptInvite: (organizationId) =>
        apiFetch('/organizations/accept-invite', { method: 'POST', body: JSON.stringify({ organizationId }) }),

    cancelInvite: (email) =>
        apiFetch(`/organizations/invite/${encodeURIComponent(email)}`, { method: 'DELETE' }),

    removeMember: (userId) =>
        apiFetch(`/organizations/members/${userId}`, { method: 'DELETE' }),

    // Team-wide FCR text format: { template, dateFormat, serialPadding }
    updateFormat: (format) =>
        apiFetch('/organizations/format', { method: 'PUT', body: JSON.stringify(format) }),

    // Named FCR templates: { name, template, dateFormat, serialPadding }. Each call returns { templates }.
    createTemplate: (data) =>
        apiFetch('/organizations/templates', { method: 'POST', body: JSON.stringify(data) }),

    updateTemplate: (id, data) =>
        apiFetch(`/organizations/templates/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

    deleteTemplate: (id) =>
        apiFetch(`/organizations/templates/${id}`, { method: 'DELETE' }),

    // Company details (team owner only). Returns { company }.
    saveCompany: (company) =>
        apiFetch('/organizations/company', { method: 'PUT', body: JSON.stringify(company) }),

    // Team recycled PO list: { list, updatedAt, updatedBy }
    getRecycledPOs: () => apiFetch('/organizations/recycled-pos'),

    saveRecycledPOs: (list) =>
        apiFetch('/organizations/recycled-pos', { method: 'PUT', body: JSON.stringify({ list }) }),

    // The team's own wording for the three porcelain lines ('' = use the site default). Returns { porcelainTexts }.
    savePorcelainTexts: (texts) =>
        apiFetch('/organizations/porcelain', { method: 'PUT', body: JSON.stringify(texts) }),
};

// ===========================================
// BILLING API (bKash, Nagad, Rocket, Upay, bank, custom)
// ===========================================

export const billingApi = {
    // { plans: [...], priceBdt, days, enabled, methods: [{ id, type, name, number, accountType, action, bankName, … }] }
    getConfig: () => apiFetch('/billing/config'),

    getPayments: () => apiFetch('/billing/payments'),

    // { planKey, methodId, senderNumber, trxId }
    submitPayment: (data) =>
        apiFetch('/billing/payments', { method: 'POST', body: JSON.stringify(data) }),
};

// ===========================================
// SITE (public: the announcement banner, whether sign-ups are open)
// ===========================================

// Feedback button: anyone can send, signed in or not
export const feedbackApi = {
    send: (data) => apiFetch('/feedback', { method: 'POST', body: JSON.stringify(data) }),
};

export const siteApi = {
    // { signupsOpen, announcement: { enabled, text, tone } }
    get: () => apiFetch('/site'),
};

// ===========================================
// ADMIN API (site admins only)
// ===========================================

const toQuery = (params = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== '' && v !== null));
    return q.toString() ? `?${q}` : '';
};

export const adminApi = {
    getStats: () => apiFetch('/admin/stats'),

    getPayments: (params) => apiFetch(`/admin/payments${toQuery(params)}`),

    approvePayment: (id) => apiFetch(`/admin/payments/${id}/approve`, { method: 'POST' }),

    rejectPayment: (id, reason) =>
        apiFetch(`/admin/payments/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }),

    getUsers: (params) => apiFetch(`/admin/users${toQuery(params)}`),
    getFeedback: (params) => apiFetch(`/admin/feedback${toQuery(params)}`),
    setFeedbackStatus: (id, status) => apiFetch(`/admin/feedback/${id}`, { method: 'PUT', body: JSON.stringify({ status }) }),
    deleteFeedback: (id) => apiFetch(`/admin/feedback/${id}`, { method: 'DELETE' }),
    setUserLimits: (id, limits) => apiFetch(`/admin/users/${id}/limits`, { method: 'PUT', body: JSON.stringify(limits) }),
    getUserProjects: (id) => apiFetch(`/admin/users/${id}/projects`),
    getProjectReadOnly: (id) => apiFetch(`/admin/projects/${id}`),
    getErrors: (params) => apiFetch(`/admin/errors${toQuery(params)}`),
    clearErrors: () => apiFetch('/admin/errors', { method: 'DELETE' }),
    deleteError: (id) => apiFetch(`/admin/errors/${id}`, { method: 'DELETE' }),
    getUserUsage: (id) => apiFetch(`/admin/users/${id}/usage`),

    // Old projects nobody owns: { projects: [{ id, name, year, boxes, copied, createdAt, updatedAt }] }
    getUnownedProjects: () => apiFetch('/admin/unowned-projects'),

    // Give them to a user. Returns { assigned: [{ id, name, renamedFrom }], skipped, user }.
    assignUnownedProjects: (projectIds, userId) =>
        apiFetch('/admin/unowned-projects/assign', { method: 'POST', body: JSON.stringify({ projectIds, userId }) }),

    // { proYearlyPriceBdt, methods: [...] }, the whole list each time. Returns { billing }.
    saveBilling: (data) =>
        apiFetch('/admin/billing', { method: 'PUT', body: JSON.stringify(data) }),

    // Go back to the server's .env values. Returns { billing }.
    resetBilling: () => apiFetch('/admin/billing', { method: 'DELETE' }),

    // Pricing plans, with how many users hold each. Returns { plans, maxPlans }.
    getPlans: () => apiFetch('/admin/plans'),

    // { name, description, priceBdt, durationDays, maxProjects (null = unlimited), maxMembers,
    //   features: { customFormats, companyDetails }, perks: [], enabled, popular, sortOrder }
    createPlan: (data) => apiFetch('/admin/plans', { method: 'POST', body: JSON.stringify(data) }),

    updatePlan: (key, data) => apiFetch(`/admin/plans/${key}`, { method: 'PUT', body: JSON.stringify(data) }),

    // The left-to-right order: every plan key once. Returns { plans }.
    orderPlans: (keys) => apiFetch('/admin/plans/order', { method: 'PUT', body: JSON.stringify({ keys }) }),

    // Site switches: { signupsOpen, announcement: { enabled, text, tone: 'info'|'warning' } }
    getSite: () => apiFetch('/admin/site'),

    saveSite: (data) => apiFetch('/admin/site', { method: 'PUT', body: JSON.stringify(data) }),

    // What admins changed, newest first: { entries: [{ id, action, summary, adminName, adminEmail, createdAt }], total, page, pages }
    getActivity: (params) => apiFetch(`/admin/activity${toQuery(params)}`),

    // Suspend (false) or reactivate (true) an account. Returns { user }.
    setUserStatus: (id, isActive) =>
        apiFetch(`/admin/users/${id}/status`, { method: 'PUT', body: JSON.stringify({ isActive }) }),

    deletePlan: (key) => apiFetch(`/admin/plans/${key}`, { method: 'DELETE' }),

    // { plan: '<plan key>', planExpiresAt: 'YYYY-MM-DD' } or { plan: 'free' }
    setUserPlan: (id, data) =>
        apiFetch(`/admin/users/${id}/plan`, { method: 'PUT', body: JSON.stringify(data) }),
};

export { ApiError };
export default apiFetch;
