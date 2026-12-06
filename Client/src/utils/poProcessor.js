// src/utils/poProcessor.js - mark each invoice as normal, recycled or mixed porcelain from its PO numbers
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { KIND_LABELS, TYPE_LABELS, parseRecycledList, porcelainFor, porcelainKind } from './porcelain';

// The three descriptions live in porcelain.js so FCR Draft uses the same rules
export { TYPE_NORMAL, TYPE_RECYCLED, TYPE_MIXED, TYPE_LABELS } from './porcelain';

export const OUTPUT_HEADERS = ['Invoice Number', 'PO Numbers', 'Description', 'Goods'];

// Accepted header names for each column (compared lower-case, without spaces, dots, dashes or underscores)
const COLUMN_NAMES = {
    Invoice: ['invoice', 'invoiceno', 'invoicenumber', 'invno', 'inv'],
    PO: ['po', 'pono', 'ponumber', 'ponumbers', 'purchaseorder', 'orderno', 'ordernumber'],
    Goods: ['goods', 'descriptionofgoods', 'goodsdescription', 'item', 'items', 'product'],
};

export const PO_FILE_COLUMNS = ['Invoice', 'PO', 'Goods'];
export const RECYCLED_FILE_COLUMNS = ['PO'];

const squash = (value) => String(value ?? '').toLowerCase().replace(/[\s._\-#:/]+/g, '');
const clean = (value) => String(value ?? '').trim();

/**
 * Read the first sheet of a CSV / XLSX / XLS file.
 * @returns {Promise<{ headers: string[], rows: string[][] }>}
 */
export async function readTable(file) {
    const ext = file.name.split('.').pop().toLowerCase();

    if (ext === 'csv' || ext === 'txt') {
        const text = await file.text();
        const result = Papa.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text, {
            skipEmptyLines: 'greedy',
            delimitersToGuess: [',', ';', '\t', '|'],
        });
        const [headers = [], ...rows] = result.data;
        return { headers: headers.map(clean), rows: rows.map((r) => r.map(clean)) };
    }

    if (ext === 'xlsx' || ext === 'xls') {
        const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const data = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', blankrows: false, raw: false });
        const [headers = [], ...rows] = data;
        return {
            headers: headers.map(clean),
            rows: rows.map((r) => r.map(clean)).filter((r) => r.some(Boolean)),
        };
    }

    throw new Error(`“.${ext}” files aren’t supported. Use CSV, XLSX or XLS.`);
}

/**
 * Find each wanted column by name (any order, any case, extra columns ignored).
 * @returns {{ index: Record<string, number>, missing: string[] }}
 */
export function findColumns(headers, wanted) {
    const squashed = headers.map(squash);
    const index = {};
    const missing = [];
    wanted.forEach((name) => {
        const at = squashed.findIndex((h) => COLUMN_NAMES[name].includes(h));
        if (at === -1) missing.push(name);
        else index[name] = at;
    });
    return { index, missing };
}

/**
 * Read one of the two files and pull out the columns it needs.
 * @param {'po'|'recycled'} kind
 * @returns {Promise<{ fileName: string, rows: Record<string,string>[], headers: string[] }>}
 */
export async function loadPoFile(file, kind) {
    const wanted = kind === 'po' ? PO_FILE_COLUMNS : RECYCLED_FILE_COLUMNS;
    const { headers, rows } = await readTable(file);
    if (headers.length === 0 || rows.length === 0) {
        throw new Error('The file has no rows under the header row.');
    }
    const { index, missing } = findColumns(headers, wanted);
    if (missing.length) {
        throw new Error(
            `Couldn’t find the ${missing.join(', ').replace(/, ([^,]*)$/, ' and $1')} column${missing.length > 1 ? 's' : ''}. ` +
            `The file has: ${headers.filter(Boolean).join(', ') || 'no header names'}.`
        );
    }
    return {
        fileName: file.name,
        headers: wanted.map((name) => headers[index[name]]),
        rows: rows.map((r) => Object.fromEntries(wanted.map((name) => [name, r[index[name]] ?? '']))),
    };
}

/**
 * Read PO lines pasted from Excel (tab-separated) or typed with commas / semicolons.
 * With a header row the columns are found by name (Goods is optional);
 * without one they are read in order: Invoice, PO, Goods.
 * @returns {{ fileName: string, rows: Record<string,string>[], headers: string[], note: string|null } | null}
 */
export function parsePastedPoLines(text) {
    if (!text.trim()) return null;
    const { data } = Papa.parse(text.trim(), { skipEmptyLines: 'greedy', delimitersToGuess: ['\t', ',', ';', '|'] });
    const table = data.map((r) => r.map(clean)).filter((r) => r.some(Boolean));
    if (table.length === 0) return null;

    const { index, missing } = findColumns(table[0], PO_FILE_COLUMNS);
    const hasHeader = !missing.includes('Invoice') && !missing.includes('PO');
    let rows;
    let headers;
    if (hasHeader) {
        rows = table.slice(1).map((r) => ({
            Invoice: r[index.Invoice] ?? '',
            PO: r[index.PO] ?? '',
            Goods: index.Goods === undefined ? '' : r[index.Goods] ?? '',
        }));
        headers = PO_FILE_COLUMNS.filter((c) => index[c] !== undefined).map((c) => table[0][index[c]]);
    } else {
        if (table.every((r) => r.length < 2)) {
            throw new Error('Paste at least two columns: Invoice and PO (Goods is optional).');
        }
        rows = table.map((r) => ({ Invoice: r[0] ?? '', PO: r[1] ?? '', Goods: r[2] ?? '' }));
        headers = ['column 1 = Invoice', 'column 2 = PO', 'column 3 = Goods'];
    }
    if (rows.length === 0) throw new Error('There are no lines under the header row.');

    const note = hasHeader && index.Goods === undefined ? 'No Goods column, so Goods will be empty.' : null;
    return { fileName: 'Pasted lines', rows, headers, note };
}

/**
 * Read recycled PO numbers written any way: one per line, or separated by commas, semicolons or tabs.
 * A "PO" header word is skipped and repeats are dropped.
 */
export function parsePastedRecycled(text) {
    if (!text.trim()) return null;
    const rows = parseRecycledList(text).map((po) => ({ PO: po }));
    if (rows.length === 0) return null;
    return { fileName: 'Pasted list', rows, headers: null, note: null };
}

/** Rows as tab-separated text, which pastes into Excel or Google Sheets as cells */
export function toTsv(rows, { header = true } = {}) {
    const cell = (v) => {
        const s = String(v ?? '');
        return /[\t\n"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = rows.map((r) => OUTPUT_HEADERS.map((h) => cell(r[h])).join('\t'));
    return (header ? [OUTPUT_HEADERS.join('\t'), ...lines] : lines).join('\n');
}

/**
 * Group PO lines by invoice and describe each invoice.
 * An invoice with only recycled POs is Recycled, with both kinds Mixed, otherwise Normal.
 * PO numbers are compared without case or surrounding spaces; the output keeps them as written.
 * @param {object[]} poRows
 * @param {object[]} recycledRows
 * @param {{ normal: string, recycled: string, mixed: string }} [texts] - the wording of each line (default: the built-in lines)
 * Each row has Type ('Normal' | 'Recycled' | 'Mixed') next to its Description text.
 */
export function processPOs(poRows, recycledRows, texts) {
    const recycled = new Set(recycledRows.map((r) => clean(r.PO).toUpperCase()).filter(Boolean));

    // Map keeps the invoices in the order they first appear in the file
    const invoices = new Map();
    let linesWithoutInvoice = 0;
    poRows.forEach((row) => {
        const invoice = clean(row.Invoice);
        if (!invoice) {
            if (clean(row.PO) || clean(row.Goods)) linesWithoutInvoice++;
            return;
        }
        if (!invoices.has(invoice)) invoices.set(invoice, { pos: [], goods: [] });
        const entry = invoices.get(invoice);
        if (clean(row.PO)) entry.pos.push(clean(row.PO));
        if (clean(row.Goods)) entry.goods.push(clean(row.Goods));
    });

    const counts = { Normal: 0, Recycled: 0, Mixed: 0 };
    const usedRecycled = new Set();
    const rows = [];
    const withoutPo = [];

    invoices.forEach(({ pos, goods }, invoice) => {
        pos.filter((po) => recycled.has(po.toUpperCase())).forEach((po) => usedRecycled.add(po.toUpperCase()));

        const type = KIND_LABELS[porcelainKind(pos, recycled)];
        const description = porcelainFor(pos, recycled, texts);
        counts[type]++;
        if (pos.length === 0) withoutPo.push(invoice);

        rows.push({
            'Invoice Number': invoice,
            'PO Numbers': pos.join(','),
            Type: type,
            Description: description,
            Goods: goods.join(','),
        });
    });

    return {
        rows,
        counts,
        recycledCount: recycled.size,
        // Recycled POs that no invoice uses: often a typo in one of the files
        unusedRecycled: [...recycled].filter((po) => !usedRecycled.has(po)),
        withoutPo,
        linesWithoutInvoice,
    };
}

const today = () => new Date().toISOString().split('T')[0];

export function downloadCsv(rows) {
    const csv = Papa.unparse(rows, { columns: OUTPUT_HEADERS });
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `output_${today()}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadExcel(rows) {
    const wb = XLSX.utils.book_new();
    // Only the output columns: Type is for the screen, not the file
    const ws = XLSX.utils.json_to_sheet(rows.map((r) => Object.fromEntries(OUTPUT_HEADERS.map((h) => [h, r[h]]))), { header: OUTPUT_HEADERS });
    ws['!cols'] = [{ wch: 16 }, { wch: 32 }, { wch: 60 }, { wch: 40 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Processed Data');
    XLSX.writeFile(wb, `output_${today()}.xlsx`);
}
