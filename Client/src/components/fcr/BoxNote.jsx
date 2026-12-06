// src/components/fcr/BoxNote.jsx - a short note pinned to one box for the team ("LC date missing")
import React, { useEffect, useRef, useState } from 'react';
import { StickyNote, Pencil, Trash2 } from 'lucide-react';

export const NOTE_MAX = 300;

/** "3:10 PM" today, otherwise "Dec 4, 3:10 PM" */
const when = (at) => {
    const d = new Date(at);
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString()
        ? time
        : `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${time}`;
};

/**
 * Shows a box's note, or the field to write one.
 * @param {{ note: {text,by,byId,at}|null, myId: string|null, editing: boolean, invoiceNo: string,
 *           onEdit: () => void, onCancel: () => void, onSave: (text: string) => Promise<void> }} props
 */
const BoxNote = ({ note, myId, editing, invoiceNo, onEdit, onCancel, onSave }) => {
    const [text, setText] = useState(note?.text || '');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const fieldRef = useRef(null);

    useEffect(() => {
        if (!editing) return;
        setText(note?.text || '');
        setError('');
        requestAnimationFrame(() => {
            fieldRef.current?.focus();
            fieldRef.current?.select();
        });
        // Start from the saved note each time the field opens
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editing]);

    const save = async (value) => {
        setSaving(true);
        setError('');
        try {
            await onSave(value);
        } catch (err) {
            setError(err.message || 'Couldn’t save the note');
        } finally {
            setSaving(false);
        }
    };

    if (editing) {
        return (
            <form
                className="mx-5 mb-3 rounded-lg border border-border bg-surface p-2.5"
                onClick={(e) => e.stopPropagation()}
                onSubmit={(e) => {
                    e.preventDefault();
                    save(text);
                }}
            >
                <label htmlFor={`note-${invoiceNo}`} className="label-mono mb-1.5 block">
                    Note for the team
                </label>
                <textarea
                    id={`note-${invoiceNo}`}
                    ref={fieldRef}
                    rows={2}
                    maxLength={NOTE_MAX}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                            e.preventDefault();
                            e.stopPropagation();
                            onCancel();
                        } else if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            save(text);
                        }
                    }}
                    placeholder="e.g. LC date missing, check with commercial"
                    className="input min-h-0 w-full resize-y py-1.5 text-[13px] leading-5"
                />
                {error && <p className="mt-1.5 text-[12px] text-danger" role="alert">{error}</p>}
                <div className="mt-2 flex items-center gap-2">
                    <span className="tabular mr-auto font-mono text-[11px] text-fg-subtle">
                        {text.length}/{NOTE_MAX}
                    </span>
                    <button type="button" onClick={onCancel} className="btn btn-ghost btn-sm" disabled={saving}>
                        Cancel
                    </button>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={saving || (!text.trim() && !note)}>
                        {saving && <span className="spinner" />}
                        {text.trim() || !note ? 'Save note' : 'Remove note'}
                    </button>
                </div>
            </form>
        );
    }

    if (!note?.text) return null;

    const mine = note.byId && note.byId === myId;
    return (
        <div className="mx-5 mb-3 flex gap-2.5 rounded-lg border border-warning/30 bg-warning-soft px-3 py-2">
            <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" aria-hidden="true" />
            <div className="min-w-0 flex-1">
                <p className="whitespace-pre-wrap break-words text-[13px] leading-5 text-fg">{note.text}</p>
                <p className="mt-0.5 text-[11px] text-fg-subtle">
                    {mine ? 'You' : note.by || 'A teammate'}
                    {note.at && (
                        <>
                            {' · '}
                            <time dateTime={note.at}>{when(note.at)}</time>
                        </>
                    )}
                </p>
            </div>
            <div className="-mr-1.5 -mt-0.5 flex shrink-0 items-start">
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onEdit();
                    }}
                    className="btn btn-ghost btn-icon btn-sm h-7 w-7"
                    aria-label={`Edit the note on invoice ${invoiceNo}`}
                    title="Edit note"
                >
                    <Pencil />
                </button>
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        save('');
                    }}
                    disabled={saving}
                    className="btn btn-ghost btn-icon btn-sm h-7 w-7"
                    aria-label={`Remove the note on invoice ${invoiceNo}`}
                    title="Remove note"
                >
                    {saving ? <span className="spinner" /> : <Trash2 />}
                </button>
            </div>
        </div>
    );
};

export default BoxNote;
