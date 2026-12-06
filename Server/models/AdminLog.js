// models/AdminLog.js - what site admins changed, so changes can be traced. Kept for 180 days.
const mongoose = require('mongoose');

const adminLogSchema = new mongoose.Schema({
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    adminName: { type: String, default: '', maxlength: 100 },
    adminEmail: { type: String, default: '', maxlength: 160 },
    // Short machine-friendly name, e.g. plan.update, payment.approve, user.suspend
    action: { type: String, required: true, maxlength: 60, index: true },
    // One readable line, e.g. “Moved Pro Max left”
    summary: { type: String, required: true, maxlength: 300 },
    createdAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 180 } },
});

module.exports = mongoose.model('AdminLog', adminLogSchema);
