// src/utils/dataFormatter.js - turn a pasted list (invoice numbers, PO numbers…) into the shape you need:
// split it, clean it, and join it again. Pure functions, so the page just calls format().

/** Where the pasted list is cut into items */
export const SPLIT_OPTIONS = [
    { id: 'auto', label: 'Anything (lines, spaces, commas…)', hint: 'Cuts at line breaks, spaces, tabs, commas and semicolons' },
    { id: 'lines', label: 'Line breaks only', hint: 'Each line is one item, spaces inside a line stay' },
    { id: 'space', label: 'Spaces', hint: 'Cuts at spaces, tabs and line breaks, but not at commas' },
    { id: 'comma', label: 'Commas', hint: 'Cuts at commas' },
    { id: 'semicolon', label: 'Semicolons', hint: 'Cuts at semicolons' },
    { id: 'custom', label: 'My own separator', hint: 'Cuts at the text you type' },
];

/** What goes between items in the result */
export const JOIN_OPTIONS = [
    { id: 'comma', label: 'Comma', value: ',', example: 'A,B,C' },
    { id: 'comma-space', label: 'Comma + space', value: ', ', example: 'A, B, C' },
    { id: 'semicolon', label: 'Semicolon', value: ';', example: 'A;B;C' },
    { id: 'space', label: 'Space', value: ' ', example: 'A B C' },
    { id: 'newline', label: 'New line', value: '\n', example: 'one per line' },
    { id: 'pipe', label: 'Pipe', value: ' | ', example: 'A | B | C' },
    { id: 'tab', label: 'Tab', value: '\t', example: 'A⇥B⇥C' },
    { id: 'custom', label: 'My own', value: null, example: 'you choose' },
];

export const CASE_OPTIONS = [
    { id: 'keep', label: 'As typed' },
    { id: 'upper', label: 'UPPER' },
    { id: 'lower', label: 'lower' },
];

export const SORT_OPTIONS = [
    { id: 'none', label: 'Keep order' },
    { id: 'asc', label: 'A → Z' },
    { id: 'desc', label: 'Z → A' },
];

export const DEFAULT_SETTINGS = {
    split: 'auto',
    customSplit: '',
    join: 'comma',
    customJoin: '',
    wrapLeft: '',
    wrapRight: '',
    prefix: '',
    suffix: '',
    letterCase: 'keep',
    sort: 'none',
    dedupe: true,
    trimEdges: false, // strip quotes, brackets and trailing commas/dots from each item
    perLine: 0, // 0 = everything on one line; N = N items per line
    onlyContaining: '',
    removeContaining: '',
    finalStop: '', // text added at the very end (e.g. a closing bracket)
    startWith: '', // text added at the very start (e.g. an opening bracket)
};

/** Ready-made settings people usually want. Customers can save their own next to these. */
export const BUILT_IN_PRESETS = [
    { id: 'comma', name: 'Comma list', settings: { ...DEFAULT_SETTINGS } },
    { id: 'lines', name: 'One per line', settings: { ...DEFAULT_SETTINGS, join: 'newline' } },
    { id: 'quoted', name: 'Quoted, comma', settings: { ...DEFAULT_SETTINGS, join: 'comma-space', wrapLeft: '"', wrapRight: '"' } },
    { id: 'sql', name: "SQL IN ('a','b')", settings: { ...DEFAULT_SETTINGS, wrapLeft: "'", wrapRight: "'", startWith: '(', finalStop: ')' } },
    { id: 'rows', name: '10 per line', settings: { ...DEFAULT_SETTINGS, join: 'comma-space', perLine: 10 } },
];

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const splitPattern = (s) => {
    switch (s.split) {
        case 'lines': return /\r\n|\r|\n/;
        case 'space': return /\s+/;
        case 'comma': return /,/;
        case 'semicolon': return /;/;
        case 'custom': return s.customSplit ? new RegExp(escapeRegex(s.customSplit)) : /\r\n|\r|\n/;
        default: return /[\s,;]+/;
    }
};

const joinText = (s) => {
    const option = JOIN_OPTIONS.find((o) => o.id === s.join) || JOIN_OPTIONS[0];
    return option.value === null ? s.customJoin : option.value;
};

const naturalCompare = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

/** Take off quotes, brackets and trailing punctuation people copy along by accident */
const trimEdges = (item) => item.replace(/^[\s"'`“”‘’([{<]+/, '').replace(/[\s"'`“”‘’)\]}>,;.:]+$/, '');

/**
 * @param {string} input - what was pasted
 * @param {object} settings - see DEFAULT_SETTINGS
 * @returns {{ output: string, items: string[], found: number, duplicates: string[], removed: number, filtered: number }}
 *   found: items in the paste (empty ones skipped); duplicates: the repeated values (once each);
 *   removed: how many items went because of repeats; filtered: how many went because of the contains rules
 */
export function format(input, settings = DEFAULT_SETTINGS) {
    const s = { ...DEFAULT_SETTINGS, ...settings };
    let items = String(input ?? '').split(splitPattern(s)).map((x) => x.trim());
    if (s.trimEdges) items = items.map(trimEdges);
    items = items.filter(Boolean);
    const found = items.length;

    if (s.letterCase === 'upper') items = items.map((x) => x.toUpperCase());
    if (s.letterCase === 'lower') items = items.map((x) => x.toLowerCase());

    // Keep / drop by text (not case sensitive)
    const before = items.length;
    const only = s.onlyContaining.trim().toLowerCase();
    const drop = s.removeContaining.trim().toLowerCase();
    if (only) items = items.filter((x) => x.toLowerCase().includes(only));
    if (drop) items = items.filter((x) => !x.toLowerCase().includes(drop));
    const filtered = before - items.length;

    const duplicates = [];
    let removed = 0;
    if (s.dedupe) {
        const seen = new Set();
        const repeated = new Set();
        items = items.filter((x) => {
            const key = x.toLowerCase();
            if (seen.has(key)) {
                repeated.add(x);
                removed += 1;
                return false;
            }
            seen.add(key);
            return true;
        });
        duplicates.push(...repeated);
    }

    if (s.sort !== 'none') {
        items = [...items].sort(naturalCompare);
        if (s.sort === 'desc') items.reverse();
    }

    const dressed = items.map((x) => `${s.wrapLeft}${s.prefix}${x}${s.suffix}${s.wrapRight}`);
    const glue = joinText(s);
    const perLine = Math.max(0, Math.floor(Number(s.perLine) || 0));

    let body;
    if (perLine > 0 && glue !== '\n') {
        const lines = [];
        for (let i = 0; i < dressed.length; i += perLine) lines.push(dressed.slice(i, i + perLine).join(glue));
        // A line ending in a separator keeps the list readable when pasted back
        body = lines.join(glue.trimEnd() + '\n');
    } else {
        body = dressed.join(glue);
    }
    const output = dressed.length ? `${s.startWith}${body}${s.finalStop}` : '';
    return { output, items, found, duplicates, removed, filtered };
}
