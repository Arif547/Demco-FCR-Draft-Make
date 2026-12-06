// config/site.js - site-wide switches an admin can change without a restart:
// whether new sign-ups are open, and an announcement banner shown to everyone.
const SiteSetting = require('../models/SiteSetting');
const { formatPorcelainTexts } = require('../utils/porcelain');

const CACHE_MS = 15 * 1000;
const TONES = ['info', 'warning'];
const DEFAULTS = {
    signupsOpen: true,
    announcement: { enabled: false, text: '', tone: 'info' },
    porcelainTexts: formatPorcelainTexts(null),
    updatedAt: null,
    updatedBy: null,
};

let cache = null;

const fromDoc = (doc) => ({
    signupsOpen: doc.signupsOpen !== false,
    announcement: {
        enabled: Boolean(doc.announcement?.enabled) && Boolean(doc.announcement?.text),
        text: doc.announcement?.text || '',
        tone: TONES.includes(doc.announcement?.tone) ? doc.announcement.tone : 'info',
    },
    porcelainTexts: formatPorcelainTexts(doc.porcelainTexts),
    updatedAt: doc.updatedAt || null,
    updatedBy: doc.updatedBy || null,
});

/** The saved switches, or the defaults (sign-ups open, no banner). Falls back to the last known values if the database can't be read. */
const getSiteConfig = async () => {
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
    try {
        const doc = await SiteSetting.findOne({ key: 'site' }).lean();
        const value = doc ? fromDoc(doc) : DEFAULTS;
        cache = { at: Date.now(), value };
        return value;
    } catch (error) {
        console.error('Reading site settings failed:', error.message);
        return cache ? cache.value : DEFAULTS;
    }
};

/**
 * @param {{ signupsOpen: boolean, announcement: { enabled: boolean, text: string, tone: string }, porcelainTexts: object }} data - already checked
 * @param {string} updatedBy
 */
const saveSiteConfig = async (data, updatedBy) => {
    const doc = await SiteSetting.findOneAndUpdate(
        { key: 'site' },
        { $set: { signupsOpen: data.signupsOpen, announcement: data.announcement, porcelainTexts: data.porcelainTexts, updatedBy: String(updatedBy || '').slice(0, 100) || null } },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
    const value = fromDoc(doc);
    cache = { at: Date.now(), value };
    return value;
};

module.exports = { TONES, getSiteConfig, saveSiteConfig };
