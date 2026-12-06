// src/utils/boxEdits.js - hand edits to a box's FCR text

/**
 * Apply an edit to a box locally. The first edit keeps the generated text in originalText;
 * editing back to it (or restoring) clears the "edited" mark.
 * @param {object} item  box from processedData
 * @param {string|null} text  new text, or null to restore the original
 */
export const applyBoxEdit = (item, text) => {
    const original = item.edited && item.originalText != null ? item.originalText : item.formattedText;
    const next = text === null ? original : text;
    const edited = next !== original;
    return { ...item, formattedText: next, edited, originalText: edited ? original : null };
};

/** How many boxes were edited by hand */
export const countEditedBoxes = (items) => (items || []).filter((b) => b.edited).length;
