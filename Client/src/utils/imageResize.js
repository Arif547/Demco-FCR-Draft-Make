// src/utils/imageResize.js - shrink an uploaded image in the browser into a small data URL,
// so logos can be saved with the settings (no file storage needed)

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'];
export const MAX_IMAGE_FILE = 5 * 1024 * 1024;

const loadImage = (file) =>
    new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('This file couldn’t be read as an image'));
        };
        img.src = url;
    });

/** Check type and size before reading. Returns an error message, or null when it's fine. */
export const checkImageFile = (file) => {
    if (!IMAGE_TYPES.includes(file.type)) return 'Choose a PNG, JPEG or WebP image.';
    if (file.size > MAX_IMAGE_FILE) return 'Choose an image under 5 MB.';
    return null;
};

/**
 * Fit the image inside a box, keeping its shape, on a transparent background.
 * @param {File} file
 * @param {{ width: number, height: number, maxLength: number }} opts - box size and the largest data URL allowed
 * @returns {Promise<string>} data:image/png|webp|jpeg;base64,…
 */
export async function shrinkImageToDataUrl(file, { width, height, maxLength }) {
    const img = await loadImage(file);
    const scale = Math.min(width / img.naturalWidth, height / img.naturalHeight, 1);
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);

    // PNG keeps it sharp; WebP, then JPEG, if the PNG is too big
    let data = canvas.toDataURL('image/png');
    if (data.length > maxLength) data = canvas.toDataURL('image/webp', 0.9);
    if (!data.startsWith('data:image/webp') && data.length > maxLength) data = canvas.toDataURL('image/jpeg', 0.9);
    if (data.length > maxLength) throw new Error('This image is too detailed to use as a logo. Try a simpler one.');
    return data;
}
