// models/Feedback.js - what visitors and users tell us through the Feedback button
const mongoose = require('mongoose');

const KINDS = ['problem', 'idea', 'question', 'other'];
const STATUSES = ['new', 'read', 'done'];

const feedbackSchema = new mongoose.Schema({
    kind: { type: String, enum: KINDS, default: 'other' },
    message: { type: String, required: true, trim: true, maxlength: 2000 },
    // Page they were on, e.g. /po-processor (no query string)
    page: { type: String, default: '', maxlength: 200 },
    // Where to reach them if they are not signed in (or want a different address)
    contact: { type: String, default: '', trim: true, maxlength: 120 },
    // Set when they were signed in
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    userName: { type: String, default: '', maxlength: 100 },
    userEmail: { type: String, default: '', maxlength: 160 },
    userPlan: { type: String, default: '', maxlength: 40 },
    status: { type: String, enum: STATUSES, default: 'new', index: true },
    createdAt: { type: Date, default: Date.now, index: true },
});

module.exports = mongoose.model('Feedback', feedbackSchema);
module.exports.KINDS = KINDS;
module.exports.STATUSES = STATUSES;
