// models/User.js - User model for SaaS multi-tenancy
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
    firebaseUid: {
        type: String,
        required: true,
        unique: true,
        index: true,
    },
    email: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        lowercase: true,
    },
    name: {
        type: String,
        required: true,
        trim: true,
        maxLength: 100,
    },
    avatar: {
        type: String,
        default: null,
    },
    // SaaS plan management
    // Key of a Plan (see models/Plan.js); 'free' for everyone until they pay
    plan: {
        type: String,
        default: 'free',
        lowercase: true,
        trim: true,
    },
    planExpiresAt: {
        type: Date,
        default: null,
    },
    // Organization reference
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization',
        default: null,
    },
    // Usage tracking
    projectCount: {
        type: Number,
        default: 0,
    },
    // Old field: project limits now come from the user's Plan
    maxProjects: {
        type: Number,
        default: 2,
    },
    // Stripe customer ID (for billing)
    stripeCustomerId: {
        type: String,
        default: null,
    },
    lastLoginAt: {
        type: Date,
        default: null,
    },
    // Set by an admin for this one person, on top of their plan. null = follow the plan.
    // maxProjects: a number, or -1 for unlimited. maxMembers: a number (their team's size limit).
    limitOverrides: {
        maxProjects: { type: Number, default: null },
        maxMembers: { type: Number, default: null },
    },
    // Last time they used the app (any signed-in request, noted at most every 5 minutes), and the
    // days (YYYY-MM-DD) they were active, newest last, up to 90. Shown to admins as usage.
    lastActiveAt: {
        type: Date,
        default: null,
    },
    activeDays: {
        type: [String],
        default: [],
    },
    isActive: {
        type: Boolean,
        default: true,
    },
    // Site admin (can open /admin). Emails in ADMIN_EMAILS are admins too.
    isAdmin: {
        type: Boolean,
        default: false,
    },
}, {
    timestamps: true,
});

// Indexes
userSchema.index({ email: 1 });
userSchema.index({ organizationId: 1 });
userSchema.index({ plan: 1 });

// Instance method: update last login
userSchema.methods.updateLastLogin = function () {
    this.lastLoginAt = new Date();
    return this.save();
};

module.exports = mongoose.model('User', userSchema);
