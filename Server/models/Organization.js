// models/Organization.js - Organization model for team access
const mongoose = require('mongoose');

const organizationSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxLength: 100,
    },
    ownerId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    members: [{
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        role: {
            type: String,
            enum: ['owner', 'member'],
            default: 'member',
        },
        joinedAt: {
            type: Date,
            default: Date.now,
        },
    }],
    // Hard limit of 2 members per organization
    maxMembers: {
        type: Number,
        default: 2,
    },
    // Invite system
    pendingInvites: [{
        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
        },
        invitedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
        },
        invitedAt: {
            type: Date,
            default: Date.now,
        },
        expiresAt: {
            type: Date,
            default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7 days
        },
    }],
    isActive: {
        type: Boolean,
        default: true,
    },
    // Team-wide FCR text format (edited in Settings > FCR format).
    // Empty/null fields mean "use the built-in default" on the client.
    fcrFormat: {
        template: { type: String, default: null, maxlength: 4000 },
        dateFormat: {
            type: String,
            enum: ['DD-MM-YYYY', 'DD/MM/YYYY', 'DD.MM.YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD MMM YYYY'],
            default: 'DD-MM-YYYY',
        },
        serialPadding: { type: Number, min: 0, max: 10, default: 6 },
        updatedAt: { type: Date, default: null },
    },
    // Recycled PO numbers, shared by the team: they decide the porcelain line of each invoice
    // (PO Processor and FCR Draft's {{porcelain}}). Kept as written; compared without case.
    // The team's own wording for the three porcelain lines; '' = use the site default
    porcelainTexts: {
        normal: { type: String, default: '', maxlength: 300 },
        recycled: { type: String, default: '', maxlength: 300 },
        mixed: { type: String, default: '', maxlength: 300 },
    },
    recycledPOs: {
        list: { type: [String], default: [] },
        updatedAt: { type: Date, default: null },
        updatedBy: { type: String, default: null, maxlength: 100 },
    },
    // Company details, edited by the team owner in Settings → Company; shown on exports and prints
    company: {
        legalName: { type: String, default: '', trim: true, maxlength: 120 },
        address: { type: String, default: '', trim: true, maxlength: 300 },
        phone: { type: String, default: '', trim: true, maxlength: 40 },
        email: { type: String, default: '', trim: true, lowercase: true, maxlength: 120 },
        website: { type: String, default: '', trim: true, maxlength: 200 },
        contactPerson: { type: String, default: '', trim: true, maxlength: 80 },
        // Bangladesh export registrations
        ercNumber: { type: String, default: '', trim: true, maxlength: 40 },
        binNumber: { type: String, default: '', trim: true, maxlength: 40 },
        tinNumber: { type: String, default: '', trim: true, maxlength: 40 },
        // data:image/png|jpeg|webp;base64,…
        logo: { type: String, default: '', maxlength: 200000 },
        updatedAt: { type: Date, default: null },
        updatedBy: { type: String, default: null, maxlength: 100 },
    },
    // Extra named FCR formats (e.g. "US buyer", "EU buyer"); fcrFormat above is the "Standard" one.
    // A project records which one made its text (FCRProject.fcrTemplateId).
    fcrTemplates: [{
        name: { type: String, required: true, trim: true, maxlength: 60 },
        template: { type: String, default: null, maxlength: 4000 },
        dateFormat: {
            type: String,
            enum: ['DD-MM-YYYY', 'DD/MM/YYYY', 'DD.MM.YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD MMM YYYY'],
            default: 'DD-MM-YYYY',
        },
        serialPadding: { type: Number, min: 0, max: 10, default: 6 },
        updatedAt: { type: Date, default: Date.now },
    }],
}, {
    timestamps: true,
});

// Indexes
organizationSchema.index({ ownerId: 1 });
organizationSchema.index({ 'members.userId': 1 });
organizationSchema.index({ 'pendingInvites.email': 1 });

// Virtual: current member count
organizationSchema.virtual('memberCount').get(function () {
    return this.members.length;
});

// Virtual: check if org can add more members
organizationSchema.virtual('canAddMember').get(function () {
    return this.members.length < this.maxMembers;
});

// Instance method: check if a user is a member
organizationSchema.methods.isMember = function (userId) {
    return this.members.some(m => m.userId.toString() === userId.toString());
};

// Instance method: check if a user is the owner
organizationSchema.methods.isOwner = function (userId) {
    return this.ownerId.toString() === userId.toString();
};

module.exports = mongoose.model('Organization', organizationSchema);
