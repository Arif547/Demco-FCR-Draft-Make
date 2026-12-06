// src/utils/projectExport.js - export a saved project: Excel file, or a print view (save as PDF from there)
import * as XLSX from 'xlsx';

const safeName = (s) => String(s || 'project').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '_').slice(0, 80);

const expNo = (b) => [b.adCode, b.expSerial, b.expYear].filter(Boolean).join('/');

/** Boxes in their order, each with whether it is copied */
const boxesOf = (project, copiedBoxes) =>
    [...(project.processedData || [])]
        .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
        .map((b) => ({ ...b, copied: Boolean(copiedBoxes?.[b.id]) }));

/**
 * One row per box with its fields, copy status and FCR text, plus a summary sheet.
 */
export function exportProjectExcel(project, copiedBoxes) {
    const boxes = boxesOf(project, copiedBoxes);
    const rows = boxes.map((b) => ({
        '#': b.index,
        'Invoice No': b.invoiceNo || '',
        'Invoice Date': b.invoiceDate || '',
        'PO Numbers': b.poNumbers || '',
        Goods: b.goods || '',
        Description: b.description || '',
        'EXP No': expNo(b),
        'Entry Date': b.entryDate || '',
        'Contract No': b.lcContact || '',
        'Contract Date': b.contactDate || '',
        Country: b.countryCode || '',
        Copied: b.copied ? 'Yes' : 'No',
        'Edited by hand': b.edited ? 'Yes' : 'No',
        Note: b.note?.text ? `${b.note.text}${b.note.by ? ` (${b.note.by})` : ''}` : '',
        'FCR text': b.formattedText || '',
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [4, 14, 12, 26, 28, 22, 20, 12, 18, 12, 8, 8, 8, 30, 60].map((wch) => ({ wch }));
    ws['!autofilter'] = { ref: ws['!ref'] };
    XLSX.utils.book_append_sheet(wb, ws, 'Boxes');

    const copied = boxes.filter((b) => b.copied).length;
    const summary = XLSX.utils.aoa_to_sheet([
        ['Project', project.name],
        ['Year', project.year],
        ['FCR format', project.fcrTemplateName || 'Standard'],
        ['Boxes', boxes.length],
        ['Copied', copied],
        ['Not copied yet', boxes.length - copied],
        ['Exported', new Date().toLocaleString()],
    ]);
    summary['!cols'] = [{ wch: 16 }, { wch: 40 }];
    XLSX.utils.book_append_sheet(wb, summary, 'Summary');

    XLSX.writeFile(wb, `${safeName(project.name)}_${project.year || ''}_FCR.xlsx`);
}

const escapeHtml = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * The team's company block (logo, name, address, contacts, registrations) as HTML, or '' when none is set.
 * Uses only simple tags and inline styles so both browsers and Word show it.
 */
const companyBlock = (company) => {
    const c = company || {};
    if (!c.legalName && !c.logo) return '';
    const contacts = [c.phone, c.email, c.website?.replace(/^https?:\/\//i, '')].filter(Boolean);
    const regs = [
        c.ercNumber && `ERC: ${c.ercNumber}`,
        c.binNumber && `BIN: ${c.binNumber}`,
        c.tinNumber && `TIN: ${c.tinNumber}`,
    ].filter(Boolean);
    const lines = [
        c.legalName && `<div style="font-size:15px;font-weight:bold;color:#111">${escapeHtml(c.legalName)}</div>`,
        c.address && `<div>${escapeHtml(c.address).split(String.fromCharCode(10)).join('<br>')}</div>`,
        contacts.length && `<div>${contacts.map(escapeHtml).join(' &middot; ')}</div>`,
        c.contactPerson && `<div>Contact: ${escapeHtml(c.contactPerson)}</div>`,
        regs.length && `<div>${regs.map(escapeHtml).join(' &middot; ')}</div>`,
    ].filter(Boolean).join('');
    return `<table class="company" cellspacing="0" cellpadding="0" style="width:100%;margin:0 0 14px 0;border-bottom:1px solid #dddddd"><tr>
${c.logo ? `<td style="width:170px;padding:0 14px 10px 0;vertical-align:top"><img src="${c.logo}" alt="" width="160" style="max-width:160px;max-height:64px"></td>` : ''}
<td style="padding:0 0 10px 0;vertical-align:top;font-size:11px;line-height:1.45;color:#555">${lines}</td>
</tr></table>`;
};

/**
 * A Word file (.doc) with every box: a heading row (number, invoice, copied or not) and the FCR text.
 * Word opens HTML saved as .doc, so the layout uses plain tables and styles Word understands.
 */
export function exportProjectDoc(project, copiedBoxes, company = null) {
    const boxes = boxesOf(project, copiedBoxes);
    const copied = boxes.filter((b) => b.copied).length;
    const title = `${project.name} (${project.year}) — FCR`;

    const body = boxes.length === 0
        ? '<p class="meta">This project has no boxes.</p>'
        : boxes
              .map(
                  (b) => `<table class="box" cellspacing="0" cellpadding="0">
<tr><td class="head">#${escapeHtml(b.index)} &middot; Invoice ${escapeHtml(b.invoiceNo)}
<span class="${b.copied ? 'done' : 'tag'}">&nbsp;&nbsp;${b.copied ? '&#10003; Copied' : 'Not copied'}${b.edited ? ' &middot; Edited' : ''}</span></td></tr>
${b.note?.text ? `<tr><td class="note">Note: ${escapeHtml(b.note.text)}${b.note.by ? ` &middot; ${escapeHtml(b.note.by)}` : ''}</td></tr>` : ''}
<tr><td class="text"><pre>${escapeHtml(b.formattedText)}</pre></td></tr>
</table>
<p class="gap">&nbsp;</p>`
              )
              .join('');

    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
  @page Section1 { size: 595.3pt 841.9pt; margin: 54pt 54pt 54pt 54pt; }
  div.Section1 { page: Section1; }
  body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color: #111111; }
  h1 { font-size: 18pt; margin: 0 0 4pt 0; }
  p.meta { color: #666666; font-size: 9.5pt; margin: 0 0 14pt 0; }
  table.box { width: 100%; border: 1px solid #bbbbbb; border-collapse: collapse; page-break-inside: avoid; }
  td.head { background: #f2f2f2; border-bottom: 1px solid #dddddd; padding: 5pt 8pt; font-weight: bold; font-size: 10pt; }
  td.text { padding: 6pt 8pt; }
  td.note { background: #fff8e1; border-bottom: 1px solid #f0e0b0; padding: 4pt 8pt; font-size: 9.5pt; color: #6b5200; }
  span.tag { color: #666666; font-weight: normal; }
  span.done { color: #1a7f37; font-weight: normal; }
  pre { margin: 0; font-family: Consolas, 'Courier New', monospace; font-size: 9.5pt; white-space: pre-wrap; }
  p.gap { margin: 0; font-size: 6pt; line-height: 6pt; }
</style>
</head>
<body>
<div class="Section1">
${companyBlock(company)}
<h1>${escapeHtml(project.name)} ${escapeHtml(project.year)}</h1>
<p class="meta">${escapeHtml(project.fcrTemplateName || 'Standard')} format &middot; ${boxes.length} boxes &middot; ${copied} copied &middot; exported ${escapeHtml(new Date().toLocaleString())}</p>
${body}
</div>
</body>
</html>`;

    // A BOM so Word reads the file as UTF-8
    const blob = new Blob([String.fromCharCode(0xfeff), html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName(project.name)}_${project.year || ''}_FCR.doc`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Open a clean page with the boxes and the browser's print dialog (choose "Save as PDF" there).
 * @param {'all'|'not-copied'} which
 * @returns {boolean} false when the browser blocked the new window
 */
export function printProject(project, copiedBoxes, which = 'all', company = null) {
    const all = boxesOf(project, copiedBoxes);
    const boxes = which === 'not-copied' ? all.filter((b) => !b.copied) : all;
    const copied = all.filter((b) => b.copied).length;

    const win = window.open('', '_blank');
    if (!win) return false;

    const title = `${project.name} (${project.year}) — FCR`;
    win.document.write(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 24px; font: 13px/1.45 -apple-system, "Segoe UI", system-ui, sans-serif; color: #111; }
  header { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px;
           border-bottom: 1px solid #ddd; padding-bottom: 12px; margin-bottom: 16px; }
  h1 { font-size: 20px; margin: 0 0 4px; }
  .meta { color: #666; font-size: 12px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  .box { border: 1px solid #ccc; border-radius: 6px; break-inside: avoid; page-break-inside: avoid; }
  .box-head { display: flex; justify-content: space-between; padding: 6px 10px; border-bottom: 1px solid #e5e5e5;
              background: #f6f6f6; font-weight: 600; font-size: 12px; }
  .tag { font-weight: 500; color: #666; }
  .tag.done { color: #1a7f37; }
  pre { margin: 0; padding: 10px; font: 11.5px/1.5 ui-monospace, Consolas, Menlo, monospace; white-space: pre-wrap; word-break: break-word; }
  .empty { color: #666; padding: 32px; text-align: center; border: 1px dashed #ccc; border-radius: 6px; }
  @media print { body { margin: 0; } @page { margin: 12mm; } }
  @media (max-width: 700px) { .grid { grid-template-columns: 1fr; } }
</style>
</head>
<body>
${companyBlock(company)}
<header>
  <div>
    <h1>${escapeHtml(project.name)} <span class="meta">${escapeHtml(project.year)}</span></h1>
    <div class="meta">${escapeHtml(project.fcrTemplateName || 'Standard')} format · ${
        which === 'not-copied' ? `${boxes.length} boxes not copied yet` : `${boxes.length} boxes`
    } · ${copied} of ${all.length} copied</div>
  </div>
  <div class="meta">Printed ${escapeHtml(new Date().toLocaleString())}</div>
</header>
${
    boxes.length === 0
        ? '<p class="empty">Every box is copied.</p>'
        : `<div class="grid">${boxes
              .map(
                  (b) => `<section class="box">
  <div class="box-head"><span>#${escapeHtml(b.index)} · Invoice ${escapeHtml(b.invoiceNo)}</span>
  <span class="tag ${b.copied ? 'done' : ''}">${b.copied ? '✓ Copied' : 'Not copied'}${b.edited ? ' · Edited' : ''}</span></div>
  <pre>${escapeHtml(b.formattedText)}</pre>
</section>`
              )
              .join('\n')}</div>`
}
<script>window.addEventListener('load', function () { setTimeout(function () { window.print(); }, 150); });</script>
</body>
</html>`);
    win.document.close();
    return true;
}
