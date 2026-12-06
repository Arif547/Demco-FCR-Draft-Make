// utils/porcelain.js - the three porcelain lines (normal, recycled, mixed) that the PO Processor and FCR Draft print.
// A team can change them; an admin can change the site-wide defaults. Blank means "use the next level up".

const KINDS = ['normal', 'recycled', 'mixed'];
const MAX_LENGTH = 300;

/** @returns {{ normal: string, recycled: string, mixed: string }} trimmed single-line texts ('' = not set), or { error } */
const cleanPorcelainTexts = (raw) => {
    const out = {};
    for (const kind of KINDS) {
        const value = String(raw?.[kind] ?? '').replace(/\s+/g, ' ').trim();
        if (value.length > MAX_LENGTH) return { error: `Each line can have up to ${MAX_LENGTH} characters` };
        out[kind] = value;
    }
    return { texts: out };
};

/** API shape of stored texts: always the three keys, '' when not set */
const formatPorcelainTexts = (stored) => Object.fromEntries(KINDS.map((k) => [k, stored?.[k] || '']));

module.exports = { KINDS, MAX_LENGTH, cleanPorcelainTexts, formatPorcelainTexts };
