// models/ErrorLog.js - errors from the server and from people's browsers, grouped so one bug is one row.
// Kept 30 days after it last happened.
const mongoose = require('mongoose');

const errorLogSchema = new mongoose.Schema({
    // Same error again = same fingerprint: counted, not stored twice
    fingerprint: { type: String, required: true, unique: true },
    source: { type: String, enum: ['server', 'client'], required: true },
    message: { type: String, default: '', maxlength: 500 },
    stack: { type: String, default: '', maxlength: 4000 },
    // server: "GET /api/projects/:id"   client: "/projects"
    where: { type: String, default: '', maxlength: 200 },
    status: { type: Number, default: null },
    count: { type: Number, default: 1 },
    // The last person it happened to
    userEmail: { type: String, default: '', maxlength: 160 },
    userAgent: { type: String, default: '', maxlength: 200 },
    firstAt: { type: Date, default: Date.now },
    lastAt: { type: Date, default: Date.now, index: { expires: 60 * 60 * 24 * 30 } },
});

module.exports = mongoose.model('ErrorLog', errorLogSchema);
