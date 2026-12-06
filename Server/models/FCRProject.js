// models/FCRProject.js - Updated with multi-tenancy support
const mongoose = require('mongoose');

const fcrProjectSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
        maxLength: 100
    },
    year: {
        type: Number,
        required: true,
    },
    description: {
        type: String,
        maxLength: 500,
        default: ''
    },
    // Multi-tenancy: ownership
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true,
    },
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization',
        default: null,
        index: true,
    },
    processedData: [{
        id: String,
        index: Number,
        description: String,
        poNumbers: String,
        goods: String,
        invoiceNo: String,
        invoiceDate: String,
        adCode: String,
        expSerial: String,
        expYear: String,
        entryDate: String,
        lcContact: String,
        contactDate: String,
        countryCode: String,
        formattedText: String,
        // Edited by hand before copying: originalText keeps the generated text for "Restore original"
        edited: { type: Boolean, default: false },
        originalText: { type: String, default: null },
        // A short note for the team, e.g. "LC date missing": { text, by, byId, at } or null
        note: { type: mongoose.Schema.Types.Mixed, default: null },
    }],
    // Which FCR format made the text: null = the team's Standard format
    fcrTemplateId: {
        type: String,
        default: null,
    },
    fcrTemplateName: {
        type: String,
        default: null,
        maxLength: 60,
    },
    copiedBoxes: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    // Who copied each box and when: { [boxId]: { by: name, byId: userId, at: Date } }
    copyLog: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    copyHistory: [{
        type: String
    }],
    totalBoxes: {
        type: Number,
        default: 0
    },
    copiedCount: {
        type: Number,
        default: 0
    },
    completionPercentage: {
        type: Number,
        default: 0
    },
    tags: [{
        type: String,
        trim: true
    }],
    isArchived: {
        type: Boolean,
        default: false
    },
    lastExportDate: {
        type: Date
    },
    exportCount: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Virtual for calculating completion percentage
fcrProjectSchema.virtual('calculatedCompletionPercentage').get(function () {
    if (!this.processedData || this.processedData.length === 0) return 0;
    const copiedCount = Object.keys(this.copiedBoxes || {}).length;
    return Math.round((copiedCount / this.processedData.length) * 100);
});

// Pre-save middleware to update statistics
fcrProjectSchema.pre('save', function (next) {
    if (this.processedData) {
        this.totalBoxes = this.processedData.length;
        this.copiedCount = Object.keys(this.copiedBoxes || {}).length;
        this.completionPercentage = this.totalBoxes > 0
            ? Math.round((this.copiedCount / this.totalBoxes) * 100)
            : 0;
    }
    next();
});

// Indexes for multi-tenancy and query performance
fcrProjectSchema.index({ userId: 1, name: 1, year: 1 }, { unique: true });
fcrProjectSchema.index({ organizationId: 1, updatedAt: -1 });
fcrProjectSchema.index({ userId: 1, updatedAt: -1 });
fcrProjectSchema.index({ createdAt: -1 });
fcrProjectSchema.index({ isArchived: 1 });

module.exports = mongoose.model('FCRProject', fcrProjectSchema);