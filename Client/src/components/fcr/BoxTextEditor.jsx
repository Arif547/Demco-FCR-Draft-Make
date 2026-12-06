// src/components/fcr/BoxTextEditor.jsx - edit one box's FCR text before copying
import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader, RotateCcw } from 'lucide-react';

/**
 * @param {{
 *   item: object,
 *   onSave: (text: string) => Promise<void>|void,
 *   onRestore: () => Promise<void>|void,
 *   onCancel: () => void,
 * }} props
 */
const BoxTextEditor = ({ item, onSave, onRestore, onCancel }) => {
    const [text, setText] = useState(item.formattedText);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const ref = useRef(null);

    // Focus with the cursor at the end
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
    }, []);

    const run = async (fn) => {
        setSaving(true);
        setError(null);
        try {
            await fn();
        } catch (err) {
            setError(err.message || 'Could not save');
            setSaving(false);
        }
    };

    const save = () => {
        if (!text.trim()) {
            setError('The box can’t be empty');
            return;
        }
        if (text === item.formattedText) {
            onCancel();
            return;
        }
        run(() => onSave(text));
    };

    return (
        // Clicks inside the editor must not copy the box or select another one
        <div className="flex flex-1 flex-col gap-2 px-4 py-3" onClick={(e) => e.stopPropagation()}>
            <label htmlFor={`edit-${item.id}`} className="sr-only">Edit the text of box {item.index}</label>
            <textarea
                id={`edit-${item.id}`}
                ref={ref}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                        e.preventDefault();
                        e.stopPropagation();
                        onCancel();
                    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        save();
                    }
                }}
                rows={Math.min(18, Math.max(8, text.split('\n').length + 1))}
                maxLength={4000}
                spellCheck={false}
                className="input resize-y font-mono text-[12.5px] leading-6"
            />
            {error && <p className="text-[12px] text-danger" role="alert">{error}</p>}
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-fg-subtle">
                    <kbd className="kbd">Ctrl</kbd> <kbd className="kbd">Enter</kbd> save · <kbd className="kbd">Esc</kbd> cancel
                </span>
                <div className="flex items-center gap-1.5">
                    {item.edited && (
                        <button
                            type="button"
                            onClick={() => run(onRestore)}
                            disabled={saving}
                            className="btn btn-ghost btn-sm"
                            title="Go back to the text made from your file"
                        >
                            <RotateCcw /> Restore original
                        </button>
                    )}
                    <button type="button" onClick={onCancel} disabled={saving} className="btn btn-ghost btn-sm">
                        Cancel
                    </button>
                    <button type="button" onClick={save} disabled={saving} className="btn btn-primary btn-sm">
                        {saving ? <Loader className="animate-spin" /> : <Check />} Save
                    </button>
                </div>
            </div>
        </div>
    );
};

export default BoxTextEditor;
