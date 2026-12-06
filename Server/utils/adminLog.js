// utils/adminLog.js - write one line to the admin activity log. Never throws: a failed log must not fail the change.
const AdminLog = require('../models/AdminLog');

/**
 * @param {import('express').Request} req - a request that passed requireAdmin (has req.dbUser)
 * @param {string} action - e.g. 'plan.update'
 * @param {string} summary - one readable line
 */
const logAdmin = async (req, action, summary) => {
    try {
        const admin = req.dbUser || {};
        await AdminLog.create({
            adminId: admin._id || null,
            adminName: admin.name || '',
            adminEmail: admin.email || '',
            action,
            summary: String(summary).slice(0, 300),
        });
    } catch (error) {
        console.error('Admin log failed:', error.message);
    }
};

module.exports = { logAdmin };
