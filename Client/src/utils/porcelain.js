// src/utils/porcelain.js - the porcelain line of an invoice, from its PO numbers and the recycled PO list
// Shared by the PO Processor and FCR Draft so both describe an invoice the same way.

export const TYPE_NORMAL = '100% PORCELAIN TABLEWARE';
export const TYPE_RECYCLED = '80% PORCELAIN, 20% RECYCLED PRE-CONSUMER PORCELAIN';
export const TYPE_MIXED = '100% PORCELAIN TABLEWARE AND 80% PORCELAIN, 20% RECYCLED PRE-CONSUMER PORCELAIN';

/** Short names for the three built-in lines */
export const TYPE_LABELS = {
    [TYPE_NORMAL]: 'Normal',
    [TYPE_RECYCLED]: 'Recycled',
    [TYPE_MIXED]: 'Mixed',
};

// The three kinds of invoice. Their wording can be changed (by a team, or site-wide by an admin),
// so code should work with the kind and look the text up, never compare against the text.
export const PORCELAIN_KINDS = ['normal', 'recycled', 'mixed'];
export const KIND_LABELS = { normal: 'Normal', recycled: 'Recycled', mixed: 'Mixed' };
export const KIND_BADGE = { normal: '', recycled: 'badge-green', mixed: 'badge-amber' };
export const KIND_RULES = { normal: 'No recycled PO', recycled: 'Only recycled POs', mixed: 'Both kinds of PO' };
export const DEFAULT_PORCELAIN_TEXTS = { normal: TYPE_NORMAL, recycled: TYPE_RECYCLED, mixed: TYPE_MIXED };
export const MAX_PORCELAIN_LENGTH = 300;
export const PORCELAIN_TEXTS_KEY = 'fcr-porcelain-texts';

/**
 * The wording to use: the built-in lines, with each layer on top replacing the kinds it sets.
 * A blank or missing kind in a layer is skipped.
 * @param {...({ normal?: string, recycled?: string, mixed?: string }|null|undefined)} layers - lowest first (site default, then team)
 * @returns {{ normal: string, recycled: string, mixed: string }}
 */
export function mergePorcelainTexts(...layers) {
    const out = { ...DEFAULT_PORCELAIN_TEXTS };
    layers.forEach((layer) => {
        PORCELAIN_KINDS.forEach((kind) => {
            const value = String(layer?.[kind] ?? '').trim();
            if (value) out[kind] = value;
        });
    });
    return out;
}

/** Where the PO Processor keeps the recycled PO list (this browser only) */
export const RECYCLED_STORAGE_KEY = 'po-processor:recycled:v1';

const HEADER_WORDS = new Set(['po', 'pono', 'ponumber', 'ponumbers', 'purchaseorder', 'orderno', 'ordernumber']);
const squash = (value) => String(value ?? '').toLowerCase().replace(/[\s._\-#:/]+/g, '');

/** Recycled PO numbers written one per line, or separated by commas, semicolons or tabs. Header words are skipped. */
export function parseRecycledList(text) {
    const seen = new Set();
    const list = [];
    String(text ?? '').split(/[\r\n,;\t]+/).map((s) => s.trim()).forEach((po) => {
        if (!po || HEADER_WORDS.has(squash(po))) return;
        const key = po.toUpperCase();
        if (seen.has(key)) return;
        seen.add(key);
        list.push(po);
    });
    return list;
}

/** The recycled PO list saved by the PO Processor, upper-cased, or an empty set */
export function readSavedRecycled() {
    try {
        return new Set(parseRecycledList(localStorage.getItem(RECYCLED_STORAGE_KEY)).map((po) => po.toUpperCase()));
    } catch {
        return new Set();
    }
}

/**
 * The separate PO numbers in one "PO Numbers" cell.
 * Separators: comma, semicolon, new line, "&", or a slash with spaces around it ("PO-1 / PO-2").
 * A slash with no spaces stays part of the number ("4500/12").
 */
export const splitPoNumbers = (cell) =>
    String(cell ?? '')
        .split(/\s*[,;\n&]\s*|\s+\/\s+/)
        .map((s) => s.trim())
        .filter(Boolean);

/**
 * 'normal' when no PO is recycled, 'recycled' when every PO is, 'mixed' when both.
 * @param {string[]} pos
 * @param {Set<string>} recycled - upper-cased PO numbers
 * @returns {'normal'|'recycled'|'mixed'}
 */
export function porcelainKind(pos, recycled) {
    const isRecycled = (po) => recycled.has(po.toUpperCase());
    const hasRecycled = pos.some(isRecycled);
    const hasNormal = pos.some((po) => !isRecycled(po));
    if (hasRecycled && hasNormal) return 'mixed';
    if (hasRecycled) return 'recycled';
    return 'normal';
}

/**
 * The porcelain line for an invoice.
 * @param {string[]} pos
 * @param {Set<string>} recycled - upper-cased PO numbers
 * @param {{ normal: string, recycled: string, mixed: string }} [texts] - the wording in use (see mergePorcelainTexts)
 */
export function porcelainFor(pos, recycled, texts = DEFAULT_PORCELAIN_TEXTS) {
    return texts[porcelainKind(pos, recycled)] || DEFAULT_PORCELAIN_TEXTS[porcelainKind(pos, recycled)];
}
