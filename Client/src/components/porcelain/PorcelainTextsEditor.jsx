// src/components/porcelain/PorcelainTextsEditor.jsx - edit the wording of the Normal / Recycled / Mixed porcelain lines
import React, { useState } from 'react';
import { AlertCircle, Check, RotateCcw } from 'lucide-react';
import {
    KIND_BADGE, KIND_LABELS, KIND_RULES, MAX_PORCELAIN_LENGTH, PORCELAIN_KINDS,
} from '../../utils/porcelain';

/**
 * One text box per kind. A blank box means "use the default", shown as the placeholder.
 * @param {{
 *   initial: object,            // the current own wording ('' = none)
 *   fallbacks: object,          // what a blank box falls back to
 *   fallbackName: string,       // e.g. 'site default'
 *   onSave: (values: object) => Promise<void>,
 *   onCancel?: () => void,
 *   saveLabel?: string,
 * }} props
 */
const PorcelainTextsEditor = ({
    initial, fallbacks, fallbackName = 'default', onSave, onCancel, saveLabel = 'Save',
}) => {
    const [values, setValues] = useState(() => ({ ...initial }));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const dirty = PORCELAIN_KINDS.some((k) => (values[k] || '').trim() !== (initial[k] || '').trim());
    const set = (kind, value) => setValues((v) => ({ ...v, [kind]: value }));

    const submit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setError('');
        try {
            await onSave(Object.fromEntries(PORCELAIN_KINDS.map((k) => [k, (values[k] || '').trim()])));
        } catch (err) {
            setError(err.message || 'Could not save');
        } finally {
            setSaving(false);
        }
    };

    return (
        <form onSubmit={submit} className="space-y-3">
            <div className="grid gap-3 lg:grid-cols-3">
                {PORCELAIN_KINDS.map((kind) => {
                    const value = values[kind] || '';
                    const id = `porcelain-${kind}`;
                    return (
                        <div key={kind} className="rounded-lg border border-border px-3 py-2.5">
                            <label htmlFor={id} className="flex flex-wrap items-center gap-2 text-[13px]">
                                <span className={`badge ${KIND_BADGE[kind]}`}>{KIND_LABELS[kind]}</span>
                                <span className="text-fg-muted">{KIND_RULES[kind]}</span>
                            </label>
                            <textarea
                                id={id}
                                rows={4}
                                maxLength={MAX_PORCELAIN_LENGTH}
                                value={value}
                                placeholder={fallbacks[kind]}
                                onChange={(e) => set(kind, e.target.value)}
                                className="input mt-2 h-auto w-full resize-y py-2 font-mono text-[12px] leading-5"
                            />
                            <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-fg-subtle">
                                <span>{value.trim() ? `${value.length}/${MAX_PORCELAIN_LENGTH}` : `Empty: uses the ${fallbackName}`}</span>
                                {value.trim() && (
                                    <button type="button" className="inline-flex items-center gap-1 hover:text-fg" onClick={() => set(kind, '')}>
                                        <RotateCcw className="h-3 w-3" aria-hidden="true" /> Use {fallbackName}
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {error && (
                <div className="note note-error" role="alert">
                    <AlertCircle aria-hidden="true" />
                    <span className="text-[13px]">{error}</span>
                </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
                <button type="submit" className="btn btn-primary btn-sm" disabled={saving || !dirty}>
                    <Check aria-hidden="true" /> {saving ? 'Saving…' : saveLabel}
                </button>
                {onCancel && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel} disabled={saving}>Cancel</button>
                )}
            </div>
        </form>
    );
};

export default PorcelainTextsEditor;
