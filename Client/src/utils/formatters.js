// src/utils/formatters.js - Shared formatting utilities
import { DEFAULT_PORCELAIN_TEXTS, porcelainFor, splitPoNumbers } from './porcelain';

// ---------------------------------------------------------------------------
// FCR format (team-editable in Settings > FCR format)
// ---------------------------------------------------------------------------

export const DATE_FORMATS = ['DD-MM-YYYY', 'DD/MM/YYYY', 'DD.MM.YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD MMM YYYY'];

/** Placeholders available in the template, with the CSV column each one comes from. */
export const FCR_FIELDS = [
    {
        key: 'porcelain',
        label: 'Porcelain line',
        column: 'PO Numbers',
        hint: '100% porcelain, recycled or mixed, from the PO numbers and your recycled PO list',
    },
    { key: 'poNumbers', label: 'PO numbers', column: 'PO Numbers' },
    { key: 'goods', label: 'Goods', column: 'Goods' },
    { key: 'description', label: 'Description', column: 'Description' },
    { key: 'invoiceNo', label: 'Invoice no.', column: 'Invoice No' },
    { key: 'invoiceDate', label: 'Invoice date', column: 'Invoice Date' },
    { key: 'adCode', label: 'AD code', column: 'AD Code' },
    { key: 'expSerial', label: 'EXP serial (padded)', column: 'EXP Serial' },
    { key: 'expYear', label: 'EXP year', column: 'EXP Year' },
    { key: 'entryDate', label: 'Entry date', column: 'Entry Date' },
    { key: 'lcContact', label: 'LC / contract no.', column: 'Lc Contact' },
    { key: 'contactDate', label: 'Contract date', column: 'Date of Contact' },
    { key: 'countryCode', label: 'Country code', column: 'Country short code' },
    { key: 'index', label: 'Row number', column: null },
];

export const DEFAULT_FCR_TEMPLATE = `{{porcelain}}
ORDER NO. : {{poNumbers}}
DESCRIPTION OF GOODS. : {{goods}}
INVOICE NO. : {{invoiceNo}}
DATE: {{invoiceDate}}
EXP NO. : {{adCode}}/{{expSerial}}/{{expYear}}
DATE: {{entryDate}}
CONTRACT NO. : {{lcContact}}
DATE: {{contactDate}}
H. S. CODE: 6911.10.00
COUNTRY: {{countryCode}}`;

export const DEFAULT_FCR_FORMAT = {
    template: DEFAULT_FCR_TEMPLATE,
    dateFormat: 'DD-MM-YYYY',
    serialPadding: 6,
};

/** Merge a saved (possibly partial / null) format with the defaults. */
export const resolveFcrFormat = (format) => ({
    template: format?.template && format.template.trim() ? format.template : DEFAULT_FCR_FORMAT.template,
    dateFormat: DATE_FORMATS.includes(format?.dateFormat) ? format.dateFormat : DEFAULT_FCR_FORMAT.dateFormat,
    serialPadding: Number.isInteger(format?.serialPadding) ? format.serialPadding : DEFAULT_FCR_FORMAT.serialPadding,
});

/**
 * Format EXP Serial number to a zero-padded string
 * @param {string|number} expSerial - Raw EXP serial value
 * @param {number} padding - Total digits (0 = no padding)
 * @returns {string} Formatted serial (e.g., "000123")
 */
export const formatExpSerial = (expSerial, padding = 6) => {
    try {
        const cleanSerial = parseInt(parseFloat(expSerial), 10);
        if (isNaN(cleanSerial)) return String(expSerial || '');
        return cleanSerial.toString().padStart(padding, '0');
    } catch {
        return String(expSerial || '');
    }
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ---------------------------------------------------------------------------
// Reading dates from the uploaded file
// ---------------------------------------------------------------------------

/** How dates are written in the uploaded file (chosen on FCR Draft before uploading). */
export const INPUT_DATE_ORDERS = [
    { id: 'auto', label: 'Detect from the file', example: null },
    { id: 'DMY', label: 'Day first', example: '15/01/2026' },
    { id: 'MDY', label: 'Month first', example: '01/15/2026' },
];

// 15/01/2026, 1-5-26, 15.01.2026 (no year-first)
const SHORT_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/;
// 2026-01-15, 2026/1/5, 2026-01-15T00:00:00
const YEAR_FIRST = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})(?:[T\s].*)?$/;

const buildDate = (y, m, d) => {
    const year = y < 100 ? 2000 + y : y;
    if (m < 1 || m > 12 || d < 1) return null;
    const date = new Date(year, m - 1, d); // local date, so no timezone shift
    return date.getMonth() === m - 1 && date.getDate() === d ? date : null;
};

/** The two numbers of a short date like 05/01/2026, or null when it isn't one */
export const shortDateParts = (value) => {
    const m = String(value ?? '').trim().match(SHORT_DATE);
    return m ? { a: Number(m[1]), b: Number(m[2]), y: Number(m[3]) } : null;
};

/**
 * Read a date cell. Year-first dates always work; short dates (05/01/2026) follow
 * `order` ('DMY' or 'MDY'); text dates like "15 Jan 2026" are read by the browser.
 * @returns {Date|null} null when it can't be read
 */
export const parseInputDate = (value, order = 'DMY') => {
    const str = String(value ?? '').trim();
    if (!str) return null;

    const ymd = str.match(YEAR_FIRST);
    if (ymd) return buildDate(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));

    const parts = shortDateParts(str);
    if (parts) {
        return order === 'MDY' ? buildDate(parts.y, parts.a, parts.b) : buildDate(parts.y, parts.b, parts.a);
    }

    // Text months ("15 Jan 2026", "Jan 15, 2026"); plain numbers are not dates
    if (/^\d+(\.\d+)?$/.test(str) || !/[a-z]/i.test(str)) return null;
    const date = new Date(str);
    return isNaN(date.getTime()) ? null : new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

/**
 * Work out whether short dates in these columns are day-first or month-first.
 * A value like 15/01/2026 can only be day-first; 01/15/2026 only month-first.
 * @returns {'DMY'|'MDY'|'mixed'|null} null when every date could be either
 */
export const detectDateOrder = (rows, columns) => {
    let dmy = 0;
    let mdy = 0;
    (rows || []).forEach((row) =>
        columns.forEach((column) => {
            const p = shortDateParts(row[column]);
            if (!p) return;
            if (p.a > 12 && p.b <= 12) dmy += 1;
            else if (p.b > 12 && p.a <= 12) mdy += 1;
        })
    );
    if (dmy && mdy) return 'mixed';
    if (dmy) return 'DMY';
    if (mdy) return 'MDY';
    return null;
};

export const DATE_COLUMNS = ['Invoice Date', 'Entry Date', 'Date of Contact'];

/** The order to read with: the chosen one, or (for 'auto') what the file shows, day-first when it can't tell */
export const resolveDateOrder = (rows, setting = 'auto') => {
    if (setting === 'DMY' || setting === 'MDY') return setting;
    return detectDateOrder(rows, DATE_COLUMNS) === 'MDY' ? 'MDY' : 'DMY';
};

/**
 * Format a date cell for the FCR text
 * @param {string} dateStr - Raw date cell
 * @param {string} pattern - One of DATE_FORMATS (default DD-MM-YYYY)
 * @param {'DMY'|'MDY'} order - How short dates in the file are written
 * @returns {string} Formatted date (e.g., "15-06-2026"), or the cell as typed when it can't be read
 */
export const formatDate = (dateStr, pattern = 'DD-MM-YYYY', order = 'DMY') => {
    if (!dateStr || dateStr === '') return '';
    const date = parseInputDate(dateStr, order);
    if (!date) return String(dateStr);

    const DD = date.getDate().toString().padStart(2, '0');
    const MM = (date.getMonth() + 1).toString().padStart(2, '0');
    const YYYY = String(date.getFullYear());
    switch (pattern) {
        case 'DD/MM/YYYY': return `${DD}/${MM}/${YYYY}`;
        case 'DD.MM.YYYY': return `${DD}.${MM}.${YYYY}`;
        case 'MM/DD/YYYY': return `${MM}/${DD}/${YYYY}`;
        case 'YYYY-MM-DD': return `${YYYY}-${MM}-${DD}`;
        case 'DD MMM YYYY': return `${DD} ${MONTHS[date.getMonth()]} ${YYYY}`;
        default: return `${DD}-${MM}-${YYYY}`;
    }
};

/**
 * Format numeric value - removes unnecessary decimals
 * @param {string|number} value - Raw numeric value
 * @returns {string} Clean number string
 */
export const formatNumber = (value) => {
    try {
        if (!value || value === '') return '';
        const num = parseFloat(value);
        if (isNaN(num)) return String(value);
        return Number.isInteger(num) ? num.toString() : num.toString();
    } catch {
        return String(value || '');
    }
};

/**
 * Fill a template. {{key}} uses a processed field (see FCR_FIELDS); any other
 * {{Column Name}} is looked up in the raw spreadsheet row, so extra columns can
 * be used too. Unknown placeholders are left as-is so mistakes are visible.
 */
export const renderFcrTemplate = (template, row, rawRow = {}) =>
    template.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, key) => {
        if (Object.prototype.hasOwnProperty.call(row, key)) return row[key] ?? '';
        if (Object.prototype.hasOwnProperty.call(rawRow, key)) return String(rawRow[key] ?? '').trim();
        return match;
    });

/**
 * Generate formatted FCR text block from a data row
 * @param {Object} row - Processed data row
 * @param {string} template - Template text (defaults to the built-in FCR layout)
 * @param {Object} rawRow - Original spreadsheet row, for {{Column Name}} placeholders
 * @returns {string} Multi-line formatted FCR text
 */
export const generateFCRText = (row, template = DEFAULT_FCR_TEMPLATE, rawRow = {}) =>
    renderFcrTemplate(template, row, rawRow);

/**
 * Process raw CSV data into structured FCR records
 * @param {Array} rawData - Parsed CSV data rows
 * @param {Object} [format] - Team FCR format ({ template, dateFormat, serialPadding }); defaults apply when missing
 * @param {Object} [options]
 * @param {'auto'|'DMY'|'MDY'} [options.dateOrder] - How short dates are written in the file
 * @param {Set<string>} [options.recycledPOs] - Upper-cased recycled PO numbers for {{porcelain}}; none = every box is 100% porcelain
 * @param {{ normal: string, recycled: string, mixed: string }} [options.porcelainTexts] - Wording of the three porcelain lines; defaults to the built-in lines
 * @returns {Array} Processed FCR records
 */
export const processCSVData = (
    rawData,
    format,
    { dateOrder = 'auto', recycledPOs = null, porcelainTexts = DEFAULT_PORCELAIN_TEXTS } = {}
) => {
    const { template, dateFormat, serialPadding } = resolveFcrFormat(format);
    const order = resolveDateOrder(rawData, dateOrder);

    return rawData.map((row, index) => {
        const expSerial = formatExpSerial(row['EXP Serial'], serialPadding);
        const invoiceDate = formatDate(row['Invoice Date'], dateFormat, order);
        const entryDate = formatDate(row['Entry Date'], dateFormat, order);
        const contactDate = formatDate(row['Date of Contact'], dateFormat, order);
        const invoiceNo = formatNumber(row['Invoice No']);
        const adCode = formatNumber(row['AD Code']);
        const expYear = formatNumber(row['EXP Year']);

        const boxId = `box_${index}`;

        const processed = {
            id: boxId,
            index: index + 1,
            description: row['Description'] || '',
            poNumbers: row['PO Numbers'] || '',
            goods: row['Goods'] || '',
            invoiceNo,
            invoiceDate,
            adCode,
            expSerial,
            expYear,
            entryDate,
            lcContact: row['Lc Contact'] || '',
            contactDate,
            countryCode: row['Country short code'] || '',
            porcelain: recycledPOs?.size
                ? porcelainFor(splitPoNumbers(row['PO Numbers']), recycledPOs, porcelainTexts)
                : porcelainTexts.normal,
        };

        processed.formattedText = generateFCRText(processed, template, row);

        return processed;
    });
};

/**
 * Required columns for FCR data CSV upload
 */
export const REQUIRED_COLUMNS = [
    'EXP Serial', 'Invoice Date', 'Entry Date', 'Date of Contact',
    'Description', 'PO Numbers', 'Invoice No', 'AD Code', 'EXP Year',
    'Lc Contact', 'Country short code', 'Goods'
];

/**
 * Validate CSV headers against required columns
 * @param {string[]} headers - CSV column headers
 * @returns {{ valid: boolean, missing: string[] }}
 */
export const validateCSVHeaders = (headers) => {
    const missing = REQUIRED_COLUMNS.filter(col => !headers.includes(col));
    return {
        valid: missing.length === 0,
        missing,
    };
};
