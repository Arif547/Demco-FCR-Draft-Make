// models/SiteSetting.js - site-wide settings an admin can change without a restart.
// One document per key: 'billing' (ways to pay) and 'site' (sign-ups, announcement banner).
const mongoose = require('mongoose');

// One way to pay: a mobile wallet number, a bank account, or anything else (custom).
// Which fields matter depends on type; see config/billing.js.
const paymentMethodSchema = new mongoose.Schema({
    type: { type: String, required: true, enum: ['bkash', 'nagad', 'rocket', 'upay', 'bank', 'custom'] },
    enabled: { type: Boolean, default: true },
    // Name customers see; required for custom, optional otherwise
    label: { type: String, default: '', trim: true, maxlength: 40 },
    // Mobile wallets
    number: { type: String, default: '', trim: true },
    accountType: { type: String, enum: ['personal', 'merchant', 'agent'], default: 'personal' },
    // Bank transfer
    bankName: { type: String, default: '', trim: true, maxlength: 80 },
    accountName: { type: String, default: '', trim: true, maxlength: 80 },
    accountNumber: { type: String, default: '', trim: true, maxlength: 40 },
    branch: { type: String, default: '', trim: true, maxlength: 80 },
    routingNumber: { type: String, default: '', trim: true, maxlength: 20 },
    // Custom: how to pay, in the admin's words
    details: { type: String, default: '', trim: true, maxlength: 500 },
    // Any method: an extra line for customers (e.g. "Write your email in the reference")
    note: { type: String, default: '', trim: true, maxlength: 200 },
    // Any method: its own logo as a small image (data:image/png|jpeg|webp;base64,…); '' = the built-in badge
    logo: { type: String, default: '', maxlength: 120000 },
});

const siteSettingSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true, enum: ['billing', 'site'] },
    proYearlyPriceBdt: { type: Number, min: 1, max: 1000000, default: 5000 },
    methods: { type: [paymentMethodSchema], default: undefined },
    // Before payment methods existed there was one bKash number; read once, removed on the next save
    bkashNumber: { type: String },
    bkashAccountType: { type: String },
    // key 'site': new sign-ups on/off, and a banner shown on every page
    signupsOpen: { type: Boolean, default: true },
    announcement: {
        enabled: { type: Boolean, default: false },
        text: { type: String, default: '', trim: true, maxlength: 300 },
        tone: { type: String, enum: ['info', 'warning'], default: 'info' },
    },
    // key 'site': the wording of the porcelain lines for everyone, unless a team changes it ('' = built-in wording)
    porcelainTexts: {
        normal: { type: String, default: '', maxlength: 300 },
        recycled: { type: String, default: '', maxlength: 300 },
        mixed: { type: String, default: '', maxlength: 300 },
    },
    updatedBy: { type: String, default: null, maxlength: 100 },
}, {
    timestamps: true,
});

module.exports = mongoose.model('SiteSetting', siteSettingSchema);
