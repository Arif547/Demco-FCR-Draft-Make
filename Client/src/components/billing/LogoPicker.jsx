// src/components/billing/LogoPicker.jsx - choose a logo image for a payment method.
// The image is shrunk to 128×128 in the browser, so it's small enough to save with the settings.
import React, { useRef, useState } from 'react';
import { AlertCircle, ImageUp, X } from 'lucide-react';
import MethodBadge from './MethodBadge';
import { IMAGE_TYPES, checkImageFile, shrinkImageToDataUrl } from '../../utils/imageResize';

const SIZE = 128;
const MAX_DATA_URL = 120000; // what the server accepts

/**
 * @param {{ type: string, logo: string, onChange: (logo: string) => void, name: string }} props
 */
const LogoPicker = ({ type, logo, onChange, name }) => {
    const inputRef = useRef(null);
    const [error, setError] = useState(null);
    const [busy, setBusy] = useState(false);

    const pick = async (file) => {
        if (!file) return;
        const problem = checkImageFile(file);
        setError(problem);
        if (problem) return;
        setBusy(true);
        try {
            onChange(await shrinkImageToDataUrl(file, { width: SIZE, height: SIZE, maxLength: MAX_DATA_URL }));
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <div>
            <p className="field-label">Logo</p>
            <div className="flex flex-wrap items-center gap-3">
                <MethodBadge type={type} logo={logo} size="lg" />
                <input
                    ref={inputRef}
                    type="file"
                    accept={IMAGE_TYPES.join(',')}
                    className="sr-only"
                    tabIndex={-1}
                    aria-hidden="true"
                    onChange={(e) => {
                        pick(e.target.files?.[0]);
                        e.target.value = '';
                    }}
                />
                <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="btn btn-secondary btn-sm">
                    <ImageUp /> {logo ? 'Change logo' : 'Upload logo'}
                </button>
                {logo && (
                    <button type="button" onClick={() => onChange('')} disabled={busy} className="btn btn-ghost btn-sm">
                        <X /> Use the default
                    </button>
                )}
            </div>
            <p className="mt-1 text-[12px] text-fg-subtle">
                {logo ? `Customers see this next to ${name}.` : 'PNG, JPEG or WebP. A square image looks best.'}
            </p>
            {error && (
                <p className="mt-1 flex items-center gap-1 text-[12px] text-danger" role="alert">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> {error}
                </p>
            )}
        </div>
    );
};

export default LogoPicker;
