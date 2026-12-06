// config/billing.js - how customers pay for Pro, and who counts as a site admin
//
// The Pro price and the payment methods (bKash, Nagad, Rocket, Upay, bank transfer, custom)
// are edited by an admin in /admin and kept in the database. Until an admin saves them,
// these .env values are used (one bKash method):
//   BKASH_NUMBER          the bKash number customers send money to (e.g. 01XXXXXXXXX)
//   BKASH_ACCOUNT_TYPE    personal | merchant | agent  (decides "Send Money" vs "Payment" wording)
//   PRO_YEARLY_PRICE_BDT  price of one year of Pro, in taka
// Always from .env:
//   ADMIN_EMAILS          comma-separated emails that can open the admin dashboard

const mongoose = require('mongoose');
const SiteSetting = require('../models/SiteSetting');

const ACCOUNT_TYPES = ['personal', 'merchant', 'agent'];
const PRO_DAYS = 365;
const MAX_METHODS = 10;
const CACHE_MS = 30 * 1000;

const WALLETS = ['bkash', 'nagad', 'rocket', 'upay'];
const METHOD_TYPES = [...WALLETS, 'bank', 'custom'];
const TYPE_NAMES = { bkash: 'bKash', nagad: 'Nagad', rocket: 'Rocket', upay: 'Upay', bank: 'Bank transfer', custom: 'Custom' };

// What the customer chooses in the wallet app, by account type
const WALLET_ACTIONS = {
    bkash: { personal: 'Send Money', merchant: 'Payment', agent: 'Cash Out' },
    nagad: { personal: 'Send Money', merchant: 'Merchant Pay', agent: 'Cash Out' },
    rocket: { personal: 'Send Money', merchant: 'Merchant Pay', agent: 'Cash Out' },
    upay: { personal: 'Send Money', merchant: 'Pay', agent: 'Cash Out' },
};

const isWallet = (type) => WALLETS.includes(type);
const methodName = (m) => m.label || TYPE_NAMES[m.type] || 'Payment';

/**
 * "01712345678", "+8801712345678", "01712-345678" -> "01712345678", or null.
 * Rocket account numbers can have a 12th check digit.
 */
const normalizeWalletNumber = (value, type = 'bkash') => {
    const digits = String(value || '').replace(/[\s-]/g, '').replace(/^\+?88/, '');
    const pattern = type === 'rocket' ? /^01[3-9]\d{8}\d?$/ : /^01[3-9]\d{8}$/;
    return pattern.test(digits) ? digits : null;
};
const normalizeBdMobile = (value) => normalizeWalletNumber(value, 'bkash');

const text = (v, max) => String(v ?? '').trim().replace(/\s+/g, ' ').slice(0, max);

// A logo is a small PNG, JPEG or WebP image sent as a data URL (the admin page shrinks it first).
// SVG is not allowed: it can carry scripts.
const LOGO_MAX = 120000;
const LOGO_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

/**
 * Check one method from the admin form and keep only the fields its type uses.
 * @returns {{ method: object } | { error: string }}
 */
const cleanMethod = (raw) => {
    const type = String(raw?.type || '');
    if (!METHOD_TYPES.includes(type)) return { error: 'Choose a payment method type' };
    const name = text(raw.label, 40) || TYPE_NAMES[type];
    const method = {
        type,
        enabled: raw.enabled !== false,
        label: text(raw.label, 40),
        note: text(raw.note, 200),
        logo: '',
    };
    if (raw.logo) {
        const logo = String(raw.logo);
        if (logo.length > LOGO_MAX || !LOGO_PATTERN.test(logo)) {
            return { error: 'The logo must be a PNG, JPEG or WebP image under 90 KB' };
        }
        method.logo = logo;
    }
    if (raw.id && mongoose.isValidObjectId(raw.id)) method._id = raw.id;

    if (isWallet(type)) {
        const number = normalizeWalletNumber(raw.number, type);
        if (!number) {
            return { error: `Enter the ${name} number, like 01712345678${type === 'rocket' ? ' (or 12 digits)' : ''}` };
        }
        method.number = number;
        method.accountType = ACCOUNT_TYPES.includes(raw.accountType) ? raw.accountType : 'personal';
    } else if (type === 'bank') {
        method.bankName = text(raw.bankName, 80);
        method.accountName = text(raw.accountName, 80);
        method.accountNumber = text(raw.accountNumber, 40);
        method.branch = text(raw.branch, 80);
        method.routingNumber = text(raw.routingNumber, 20);
        if (!method.bankName) return { error: 'Enter the bank name' };
        if (!method.accountName) return { error: 'Enter the account name' };
        if (!/^[A-Za-z0-9][A-Za-z0-9 -]{3,39}$/.test(method.accountNumber)) {
            return { error: 'Enter the account number (4–40 digits or letters)' };
        }
        if (method.routingNumber && !/^\d{5,20}$/.test(method.routingNumber)) {
            return { error: 'Routing number should be digits only' };
        }
    } else {
        // Custom: line breaks in the details are kept
        method.details = String(raw.details ?? '').trim().slice(0, 500);
        if (!method.label) return { error: 'Give the custom method a name customers will recognise' };
        if (!method.details) return { error: 'Write how customers should pay with this method' };
    }
    return { method };
};

/** Every field of a stored method, with a string id */
const toMethod = (m, fallbackId) => ({
    id: m._id ? String(m._id) : fallbackId,
    type: m.type,
    enabled: m.enabled !== false,
    label: m.label || '',
    name: methodName(m),
    number: m.number || '',
    accountType: m.accountType || 'personal',
    action: isWallet(m.type) ? WALLET_ACTIONS[m.type][m.accountType || 'personal'] : null,
    bankName: m.bankName || '',
    accountName: m.accountName || '',
    accountNumber: m.accountNumber || '',
    branch: m.branch || '',
    routingNumber: m.routingNumber || '',
    details: m.details || '',
    note: m.note || '',
    logo: m.logo || '',
});

/** What customers see: only the fields that type uses */
const publicMethod = (m) => {
    const base = { id: m.id, type: m.type, name: m.name, note: m.note, logo: m.logo };
    if (isWallet(m.type)) return { ...base, number: m.number, accountType: m.accountType, action: m.action };
    if (m.type === 'bank') {
        const { bankName, accountName, accountNumber, branch, routingNumber } = m;
        return { ...base, bankName, accountName, accountNumber, branch, routingNumber };
    }
    return { ...base, details: m.details };
};

const fromEnv = () => {
    const type = (process.env.BKASH_ACCOUNT_TYPE || 'personal').trim().toLowerCase();
    const number = normalizeBdMobile((process.env.BKASH_NUMBER || '').trim());
    return {
        proYearlyPriceBdt: Math.max(1, parseInt(process.env.PRO_YEARLY_PRICE_BDT, 10) || 5000),
        proDays: PRO_DAYS,
        methods: number
            ? [toMethod({ type: 'bkash', number, accountType: ACCOUNT_TYPES.includes(type) ? type : 'personal' }, 'env-bkash')]
            : [],
        source: 'env',
        updatedAt: null,
        updatedBy: null,
    };
};

const fromDoc = (doc) => {
    let methods;
    if (Array.isArray(doc.methods)) {
        methods = doc.methods.map((m) => toMethod(m));
    } else {
        // Saved before payment methods existed: one bKash number
        const number = normalizeBdMobile(doc.bkashNumber);
        methods = number
            ? [toMethod({ type: 'bkash', number, accountType: doc.bkashAccountType || 'personal' }, 'legacy-bkash')]
            : [];
    }
    return {
        proYearlyPriceBdt: doc.proYearlyPriceBdt,
        proDays: PRO_DAYS,
        methods,
        source: 'admin',
        updatedAt: doc.updatedAt,
        updatedBy: doc.updatedBy,
    };
};

// A short cache, so every request doesn't read the database
let cache = null;

/**
 * The settings saved by an admin, or the .env values when none are saved.
 * If the database can't be read, the last known values (or .env) are used.
 * @returns {Promise<{ proYearlyPriceBdt: number, proDays: number, methods: object[],
 *   source: 'admin'|'env', updatedAt: Date|null, updatedBy: string|null }>}
 */
const getBillingConfig = async () => {
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
    try {
        const doc = await SiteSetting.findOne({ key: 'billing' }).lean();
        const value = doc ? fromDoc(doc) : fromEnv();
        cache = { at: Date.now(), value };
        return value;
    } catch (error) {
        console.error('Reading billing settings failed:', error.message);
        return cache ? cache.value : fromEnv();
    }
};

/** Methods customers can pay with right now */
const enabledMethods = (config) => config.methods.filter((m) => m.enabled);

/**
 * Save the price and the whole list of methods (already checked with cleanMethod).
 * @param {{ proYearlyPriceBdt: number, methods: object[] }} data
 * @param {string} updatedBy - who saved them
 */
const saveBillingConfig = async (data, updatedBy) => {
    const doc = await SiteSetting.findOneAndUpdate(
        { key: 'billing' },
        {
            $set: {
                proYearlyPriceBdt: data.proYearlyPriceBdt,
                methods: data.methods,
                updatedBy: String(updatedBy || '').slice(0, 100) || null,
            },
            $unset: { bkashNumber: 1, bkashAccountType: 1 },
        },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
    const value = fromDoc(doc);
    cache = { at: Date.now(), value };
    return value;
};

/** Forget the saved settings and go back to the .env values */
const resetBillingConfig = async () => {
    await SiteSetting.deleteOne({ key: 'billing' });
    cache = null;
    return getBillingConfig();
};

const adminEmails = () =>
    (process.env.ADMIN_EMAILS || '')
        .split(',')
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);

/** A site admin: flagged in the database, or listed in ADMIN_EMAILS */
const isAdminUser = (user) => Boolean(user && (user.isAdmin || adminEmails().includes(String(user.email).toLowerCase())));

module.exports = {
    ACCOUNT_TYPES,
    MAX_METHODS,
    METHOD_TYPES,
    TYPE_NAMES,
    isWallet,
    cleanMethod,
    publicMethod,
    enabledMethods,
    getBillingConfig,
    saveBillingConfig,
    resetBillingConfig,
    isAdminUser,
    normalizeBdMobile,
    normalizeWalletNumber,
};
