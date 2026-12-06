// src/utils/dataChecks.js - find problems in uploaded rows before they become FCR text
//
// Checks only what the chosen FCR format prints, so a blank column the template never
// uses is not reported. Severity: 'error' = the text will be wrong or have a blank,
// 'warning' = worth a look (duplicates, values printed as typed).
import {
    DATE_COLUMNS,
    FCR_FIELDS,
    REQUIRED_COLUMNS,
    detectDateOrder,
    parseInputDate,
    resolveDateOrder,
    resolveFcrFormat,
    shortDateParts,
} from './formatters';

const FIELD_BY_KEY = Object.fromEntries(FCR_FIELDS.map((f) => [f.key, f]));
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const ORDER_NAME = { DMY: 'day first', MDY: 'month first' };

const text = (v) => String(v ?? '').trim();
const readable = (d) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

/** Placeholder names used in a template, e.g. ['poNumbers', 'Net Weight'] */
export const templatePlaceholders = (template) => [
    ...new Set([...template.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1])),
];

/**
 * How a date cell will be read.
 * @param raw - the cell
 * @param ctx - { setting: 'auto'|'DMY'|'MDY', order: 'DMY'|'MDY' (used), detected: 'DMY'|'MDY'|'mixed'|null }
 * @returns null when it is fine, otherwise { severity, message }
 */
export const checkDateValue = (raw, { setting = 'auto', order = 'DMY', detected = null } = {}) => {
    const value = text(raw);
    if (!value) return null;

    if (/^\d{5}(\.\d+)?$/.test(value)) {
        return { severity: 'error', message: 'Looks like an Excel date number. Format the cell as a date, or upload the .xlsx file.' };
    }

    const date = parseInputDate(value, order);
    const parts = shortDateParts(value);

    if (!date) {
        if (parts) {
            const other = order === 'DMY' ? 'MDY' : 'DMY';
            if (parseInputDate(value, other)) {
                return {
                    severity: 'error',
                    message: `Can’t be read ${ORDER_NAME[order]}, so it is printed as typed. Is this file ${ORDER_NAME[other]}? Change “Dates in your file”.`,
                };
            }
            return { severity: 'error', message: 'Not a real date (check the day and month), so it is printed as typed.' };
        }
        return { severity: 'error', message: 'Not a date we can read, so it is printed as typed. Use 15/01/2026, 2026-01-15 or an Excel date cell.' };
    }

    const year = date.getFullYear();
    if (year < 1990 || year > 2100) {
        return { severity: 'error', message: `Read as the year ${year}. Check the cell.` };
    }

    // 05/01/2026 could be either way round. Only worth a look when we had to guess.
    if (setting === 'auto' && !detected && parts && parts.a <= 12 && parts.b <= 12 && parts.a !== parts.b) {
        return {
            severity: 'warning',
            message: `Read as ${readable(date)} (${ORDER_NAME[order]}). If that’s wrong, change “Dates in your file”.`,
        };
    }
    return null;
};

/**
 * Check uploaded rows against the FCR format that will be used.
 * @returns {{
 *   issues: { severity: 'error'|'warning', row: number|null, invoice: string, column: string, value: string, message: string }[],
 *   errorCount: number, warningCount: number, rowsWithIssues: number, emptyRows: number[],
 *   dates: { setting: string, order: 'DMY'|'MDY', detected: 'DMY'|'MDY'|'mixed'|null, hasShortDates: boolean }
 * }} row is the box number (1-based); null for file-wide issues
 */
export const checkRows = (rows, format, { dateOrder = 'auto' } = {}) => {
    const issues = [];
    const emptyRows = [];
    const dates = {
        setting: dateOrder,
        order: resolveDateOrder(rows, dateOrder),
        detected: detectDateOrder(rows, DATE_COLUMNS),
        hasShortDates: (rows || []).some((r) => DATE_COLUMNS.some((c) => shortDateParts(r[c]))),
    };
    if (!rows?.length) return { issues, errorCount: 0, warningCount: 0, rowsWithIssues: 0, emptyRows, dates };

    const { template } = resolveFcrFormat(format);
    const placeholders = templatePlaceholders(template);
    const headers = new Set(rows.flatMap((r) => Object.keys(r)));

    // Columns the template prints: built-in fields map to their column, others are raw column names
    const usedColumns = new Set();
    const unknown = [];
    placeholders.forEach((p) => {
        const field = FIELD_BY_KEY[p];
        if (field) {
            if (field.column) usedColumns.add(field.column);
        } else if (headers.has(p)) {
            usedColumns.add(p);
        } else {
            unknown.push(p);
        }
    });

    unknown.forEach((p) =>
        issues.push({
            severity: 'warning',
            row: null,
            invoice: '',
            column: p,
            value: '',
            message: `The format uses {{${p}}}, but the file has no column with that name. It will be printed as typed.`,
        })
    );

    if (dates.detected === 'mixed') {
        issues.push({
            severity: 'error',
            row: null,
            invoice: '',
            column: '',
            value: '',
            message: `This file has both day-first (15/01) and month-first (01/15) dates. They’re all read ${ORDER_NAME[dates.order]}; fix the others in the file.`,
        });
    }

    const seenInvoice = new Map();
    const seenExp = new Map();

    rows.forEach((row, i) => {
        const box = i + 1;
        const invoice = text(row['Invoice No']);
        const add = (severity, column, message) =>
            issues.push({ severity, row: box, invoice, column, value: text(row[column]), message });

        if (REQUIRED_COLUMNS.every((c) => !text(row[c]))) {
            emptyRows.push(i);
            issues.push({ severity: 'error', row: box, invoice: '', column: '', value: '', message: 'Empty row. It would make an empty box.' });
            return;
        }

        usedColumns.forEach((column) => {
            if (!text(row[column])) add('error', column, 'Empty. This line of the FCR text will be blank.');
        });

        DATE_COLUMNS.forEach((column) => {
            if (!usedColumns.has(column)) return;
            const problem = checkDateValue(row[column], dates);
            if (problem) add(problem.severity, column, problem.message);
        });

        const serial = text(row['EXP Serial']);
        if (usedColumns.has('EXP Serial') && serial && isNaN(parseFloat(serial))) {
            add('warning', 'EXP Serial', 'Not a number, so it is printed as typed without zero-padding.');
        }

        const country = text(row['Country short code']);
        if (usedColumns.has('Country short code') && country && !/^[A-Za-z]{2,3}$/.test(country)) {
            add('warning', 'Country short code', 'Country codes are usually 2–3 letters (e.g. US, DE).');
        }

        if (invoice) {
            const key = invoice.replace(/\.0+$/, '');
            if (seenInvoice.has(key)) add('warning', 'Invoice No', `Same invoice no. as box ${seenInvoice.get(key)}.`);
            else seenInvoice.set(key, box);
        }

        const expKey = [row['AD Code'], row['EXP Serial'], row['EXP Year']].map((v) => text(v).replace(/\.0+$/, '')).join('/');
        if (serial && expKey !== '//') {
            if (seenExp.has(expKey)) add('warning', 'EXP Serial', `Same EXP no. as box ${seenExp.get(expKey)}.`);
            else seenExp.set(expKey, box);
        }
    });

    // Sort: file-wide first, then by box; errors before warnings within a box
    issues.sort((a, b) => (a.row ?? 0) - (b.row ?? 0) || (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1));

    return {
        issues,
        errorCount: issues.filter((x) => x.severity === 'error').length,
        warningCount: issues.filter((x) => x.severity === 'warning').length,
        rowsWithIssues: new Set(issues.filter((x) => x.row).map((x) => x.row)).size,
        emptyRows,
        dates,
    };
};
