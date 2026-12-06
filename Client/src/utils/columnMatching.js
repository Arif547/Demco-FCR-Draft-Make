// src/utils/columnMatching.js - match an uploaded sheet's headers to the columns FCR needs
//
// Order of matching for each required column:
//   1. the exact header, or the same words ignoring case/spaces/dots ("INVOICE NO." = "Invoice No")
//   2. what the user picked last time on this device (saved)
//   3. a known other name ("Inv No", "Country") - suggested, the user confirms
//   4. nothing - the user picks a column or "Leave empty"
import { REQUIRED_COLUMNS } from './formatters';

const SAVED_KEY = 'fcr-column-matches:v1';
export const EMPTY_COLUMN = '__empty__';

export const normalizeHeader = (h) => String(h ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Other names people use for each column (compared after normalizeHeader)
const SYNONYMS = {
    'EXP Serial': ['expserial', 'expno', 'expnumber', 'expsl', 'expslno', 'expserialno', 'serial', 'serialno', 'exp'],
    'Invoice Date': ['invoicedate', 'invdate', 'invoicedt', 'invdt', 'dateofinvoice'],
    'Entry Date': ['entrydate', 'expdate', 'expentrydate', 'entrydt', 'dateofentry'],
    'Date of Contact': ['dateofcontact', 'contactdate', 'contractdate', 'dateofcontract', 'lcdate', 'lccontactdate', 'lccontractdate', 'scdate'],
    'Description': ['description', 'desc', 'boxdescription', 'details', 'boxdetails'],
    'PO Numbers': ['ponumbers', 'ponumber', 'pono', 'ponos', 'po', 'orderno', 'ordernumber', 'ordernos', 'purchaseorder'],
    'Invoice No': ['invoiceno', 'invoicenumber', 'invno', 'invnumber', 'invoice', 'inv'],
    'AD Code': ['adcode', 'ad', 'adno', 'authoriseddealercode', 'authorizeddealercode', 'dealercode'],
    'EXP Year': ['expyear', 'expyr', 'year'],
    'Lc Contact': ['lccontact', 'lccontract', 'lcno', 'lcnumber', 'lc', 'contractno', 'contractnumber', 'scno', 'salescontract', 'salescontractno'],
    'Country short code': ['countryshortcode', 'countrycode', 'country', 'destination', 'destinationcountry', 'countryofdestination'],
    'Goods': ['goods', 'descriptionofgoods', 'goodsdescription', 'item', 'items', 'product', 'products', 'commodity'],
};

export const readSavedMatches = () => {
    try {
        return JSON.parse(localStorage.getItem(SAVED_KEY)) || {};
    } catch {
        return {};
    }
};

/** Remember picks: { [required column]: normalized source header | EMPTY_COLUMN } */
export const saveMatches = (mapping) => {
    const saved = readSavedMatches();
    Object.entries(mapping).forEach(([target, source]) => {
        if (source === target) return;
        saved[target] = source === EMPTY_COLUMN ? EMPTY_COLUMN : normalizeHeader(source);
    });
    try {
        localStorage.setItem(SAVED_KEY, JSON.stringify(saved));
    } catch {
        /* ignore */
    }
};

/**
 * Match file headers to the required columns.
 * @returns {{
 *   mapping: Record<string, string|null>,   // required column -> file header, EMPTY_COLUMN, or null (unresolved)
 *   how: Record<string, 'exact'|'saved'|'suggested'|null>,
 *   needsReview: boolean,                    // true when something is suggested or unresolved
 * }}
 */
export const matchColumns = (headers, saved = readSavedMatches()) => {
    const byNorm = new Map();
    headers.forEach((h) => {
        const n = normalizeHeader(h);
        if (n && !byNorm.has(n)) byNorm.set(n, h);
    });
    const used = new Set();
    const mapping = {};
    const how = {};

    const take = (target, header, kind) => {
        mapping[target] = header;
        how[target] = kind;
        if (header !== EMPTY_COLUMN) used.add(header);
    };

    // 1. exact / same words
    REQUIRED_COLUMNS.forEach((target) => {
        const header = headers.includes(target) ? target : byNorm.get(normalizeHeader(target));
        if (header) take(target, header, 'exact');
    });

    // 2. saved picks
    REQUIRED_COLUMNS.forEach((target) => {
        if (mapping[target]) return;
        const s = saved[target];
        if (s === EMPTY_COLUMN) take(target, EMPTY_COLUMN, 'saved');
        else if (s && byNorm.has(s) && !used.has(byNorm.get(s))) take(target, byNorm.get(s), 'saved');
    });

    // 3. known other names, most specific names first
    REQUIRED_COLUMNS.forEach((target) => {
        if (mapping[target]) return;
        const hit = SYNONYMS[target]
            .map((n) => byNorm.get(n))
            .find((h) => h && !used.has(h));
        if (hit) take(target, hit, 'suggested');
    });

    // 4. header containing the column's words ("Invoice No (Commercial)")
    REQUIRED_COLUMNS.forEach((target) => {
        if (mapping[target]) return;
        const t = normalizeHeader(target);
        const hit = headers.find((h) => !used.has(h) && normalizeHeader(h).includes(t));
        if (hit) take(target, hit, 'suggested');
        else {
            mapping[target] = null;
            how[target] = null;
        }
    });

    const needsReview = REQUIRED_COLUMNS.some((t) => how[t] === 'suggested' || how[t] === null);
    return { mapping, how, needsReview };
};

/** Copy each matched column's values under the required name. Original columns are kept for {{Column}} placeholders. */
export const applyColumnMapping = (rows, mapping) =>
    rows.map((row) => {
        const next = { ...row };
        Object.entries(mapping).forEach(([target, source]) => {
            if (source === target) return;
            next[target] = source && source !== EMPTY_COLUMN ? row[source] ?? '' : '';
        });
        return next;
    });

/** The matches worth telling the user about (anything that isn't the exact header) */
export const describeMapping = (mapping) =>
    Object.entries(mapping)
        .filter(([target, source]) => source !== target)
        .map(([target, source]) => ({ target, source }));
