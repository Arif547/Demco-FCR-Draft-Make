// utils/company.js - the team's company details (shown in Settings → Company and on exports)
const { body } = require('express-validator');

// Field name, max length, and the message when it's too long
const TEXT_FIELDS = [
    ['legalName', 120],
    ['address', 300],
    ['phone', 40],
    ['email', 120],
    ['website', 200],
    ['contactPerson', 80],
    ['ercNumber', 40],
    ['binNumber', 40],
    ['tinNumber', 40],
];

// A small PNG, JPEG or WebP image as a data URL (the page shrinks it first). No SVG: it can carry scripts.
const LOGO_MAX = 200000;
const LOGO_PATTERN = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

const companyRules = [
    ...TEXT_FIELDS.map(([field, max]) =>
        body(field).optional({ values: 'null' }).isString().trim().isLength({ max })
            .withMessage(`${field} can have at most ${max} characters`)
    ),
    body('email').optional({ values: 'falsy' }).isEmail().withMessage('Enter a valid company email'),
    body('website').optional({ values: 'falsy' })
        .isURL({ require_protocol: false, protocols: ['http', 'https'] }).withMessage('Enter a valid website, like example.com'),
    body('logo').optional({ values: 'falsy' }).isString()
        .custom((v) => v.length <= LOGO_MAX && LOGO_PATTERN.test(v))
        .withMessage('The logo must be a PNG, JPEG or WebP image under 150 KB'),
];

/** Only the known fields, trimmed; '' for anything not sent */
const pickCompany = (input) => {
    const out = {};
    for (const [field, max] of TEXT_FIELDS) {
        out[field] = String(input[field] ?? '').trim().slice(0, max);
    }
    // Line breaks are kept in the address; other fields are one line
    for (const [field] of TEXT_FIELDS) {
        if (field !== 'address') out[field] = out[field].replace(/\s+/g, ' ');
    }
    if (out.website && !/^https?:\/\//i.test(out.website)) out.website = `https://${out.website}`;
    out.logo = input.logo ? String(input.logo) : '';
    return out;
};

/** What the client gets: every field, '' when empty */
const formatCompany = (company) => {
    const c = company || {};
    const out = {};
    for (const [field] of TEXT_FIELDS) out[field] = c[field] || '';
    out.logo = c.logo || '';
    out.updatedAt = c.updatedAt || null;
    out.updatedBy = c.updatedBy || null;
    return out;
};

module.exports = { companyRules, pickCompany, formatCompany };
