// models/Plan.js - a pricing plan an admin can edit: price, how long it lasts, and what it allows.
// 'free' is the plan everyone starts on; it can be edited but not deleted.
const mongoose = require('mongoose');

const planSchema = new mongoose.Schema({
    // Short id used in the database and the API (e.g. free, yearly, business). Never changes.
    key: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9][a-z0-9-]{1,29}$/ },
    name: { type: String, required: true, trim: true, maxlength: 40 },
    description: { type: String, default: '', trim: true, maxlength: 200 },
    // Taka for one period. 0 only for the free plan.
    priceBdt: { type: Number, default: 0, min: 0, max: 1000000 },
    // How long one payment lasts. 0 = no end (the free plan).
    durationDays: { type: Number, default: 0, min: 0, max: 3650 },
    // Limits. maxProjects null = unlimited.
    maxProjects: { type: Number, default: null, min: 1, max: 1000000 },
    maxMembers: { type: Number, default: 2, min: 1, max: 50 },
    // Switches for features the server checks
    features: {
        customFormats: { type: Boolean, default: true },
        companyDetails: { type: Boolean, default: true },
    },
    // Bullet points shown on the plan card
    perks: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
    // Customers can buy it (the free plan is always on)
    enabled: { type: Boolean, default: true },
    // Shows a "Most popular" tag
    popular: { type: Boolean, default: false },
    sortOrder: { type: Number, default: 0 },
    updatedBy: { type: String, default: null, maxlength: 100 },
}, {
    timestamps: true,
});

module.exports = mongoose.model('Plan', planSchema);
