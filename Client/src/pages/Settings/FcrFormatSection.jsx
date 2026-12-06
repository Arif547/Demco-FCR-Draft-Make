// src/pages/Settings/FcrFormatSection.jsx - the team's FCR formats: Standard plus named templates
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AlertCircle, Check, Copy, Info, Loader, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { organizationsApi } from '../../utils/api';
import { DATE_FORMATS, DEFAULT_FCR_FORMAT, FCR_FIELDS, processCSVData } from '../../utils/formatters';
import { findFcrTemplate, getFcrTemplates, isCustomFormat } from '../../utils/fcrTemplates';
import usePorcelainTexts from '../../hooks/usePorcelainTexts';
import PorcelainTextsEditor from '../../components/porcelain/PorcelainTextsEditor';

// One row from the downloadable sample file, used for the live preview
const PREVIEW_ROW = {
    'EXP Serial': '123',
    'Invoice Date': '2026-01-15',
    'Entry Date': '2026-01-20',
    'Date of Contact': '2025-12-01',
    'Description': 'Box 1 - 120 CTNS',
    'PO Numbers': 'PO-10001',
    'Invoice No': '5001',
    'AD Code': '1234',
    'EXP Year': '2026',
    'Lc Contact': 'LC-2025-0001',
    'Country short code': 'US',
    'Goods': 'Porcelain Dinner Set',
};

const PADDING_OPTIONS = [0, 4, 5, 6, 7, 8];
const MAX_TEMPLATES = 20;

// Saving the built-in default template stores null, so future default updates still apply
const toPayload = ({ template, dateFormat, serialPadding }) => ({
    template: template === DEFAULT_FCR_FORMAT.template ? null : template,
    dateFormat,
    serialPadding,
});

const FcrFormatSection = ({ organization, refreshProfile }) => {
    const templates = useMemo(() => getFcrTemplates(organization), [organization]);
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedId = searchParams.get('template');
    const selected = findFcrTemplate(templates, requestedId) || templates[0];

    const [editorDirty, setEditorDirty] = useState(false);
    const [message, setMessage] = useState(null);
    const [creating, setCreating] = useState(null); // { name, copyFrom } while the "New template" form is open
    const [busy, setBusy] = useState(false);

    const namedCount = templates.length - 1;

    const selectTemplate = (id, { force = false } = {}) => {
        if (!force && editorDirty && !window.confirm('You have unsaved changes to this format. Discard them?')) return;
        setSearchParams(
            (prev) => {
                const next = new URLSearchParams(prev);
                next.set('tab', 'format');
                if (id) next.set('template', id);
                else next.delete('template');
                return next;
            },
            { replace: true }
        );
        setEditorDirty(false);
        setMessage(null);
    };

    const openCreate = () => {
        setMessage(null);
        setCreating({ name: '', copyFrom: selected.id ?? '' });
    };

    const handleCreate = async (e) => {
        e.preventDefault();
        const name = creating.name.trim();
        if (!name) return;
        if (editorDirty && !window.confirm('You have unsaved changes to this format. Discard them?')) return;
        const source = findFcrTemplate(templates, creating.copyFrom || null) || templates[0];
        setBusy(true);
        setMessage(null);
        try {
            const res = await organizationsApi.createTemplate({ name, ...toPayload(source) });
            await refreshProfile();
            setCreating(null);
            selectTemplate(res.template.id, { force: true });
            setMessage({ type: 'success', text: `Template “${res.template.name}” created from ${source.name}. Edit it below.` });
        } catch (err) {
            setMessage({ type: 'error', text: err.message || 'Failed to create the template' });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="space-y-6">
            {/* Template list */}
            <section className="card" aria-labelledby="fcr-templates-title">
                <div className="card-header">
                    <h2 id="fcr-templates-title" className="heading-sm">FCR formats</h2>
                    <p className="copy mt-1">
                        <strong className="font-medium text-fg">Standard</strong> is used unless you pick another one.
                        Add templates for buyers or countries that need different text, then choose one on FCR Draft.
                        Shared with your whole team.
                    </p>
                </div>
                <div className="p-5">
                    <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="FCR formats">
                        {templates.map((t) => {
                            const active = t.id === selected.id;
                            return (
                                <button
                                    key={t.id ?? 'standard'}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => !active && selectTemplate(t.id)}
                                    className={`inline-flex h-8 max-w-[16rem] items-center gap-2 rounded-md border px-3 text-[13px] transition-colors ${
                                        active
                                            ? 'border-fg bg-fg text-bg'
                                            : 'border-border bg-surface text-fg-muted hover:border-border-strong hover:text-fg'
                                    }`}
                                >
                                    <span className="truncate">{t.name}</span>
                                    {t.isStandard && (
                                        <span className={`font-mono text-[10px] uppercase tracking-wide ${active ? 'text-bg/70' : 'text-fg-subtle'}`}>
                                            default
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                        {!creating && (
                            <button
                                type="button"
                                onClick={openCreate}
                                disabled={namedCount >= MAX_TEMPLATES}
                                className="btn btn-ghost btn-sm"
                                title={namedCount >= MAX_TEMPLATES ? `Up to ${MAX_TEMPLATES} templates` : undefined}
                            >
                                <Plus /> New template
                            </button>
                        )}
                    </div>

                    {creating && (
                        <form onSubmit={handleCreate} className="animate-in mt-4 grid gap-3 rounded-lg border border-border bg-bg-subtle p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)_auto] sm:items-end">
                            <div>
                                <label htmlFor="new-template-name" className="field-label">Name</label>
                                <input
                                    id="new-template-name"
                                    autoFocus
                                    value={creating.name}
                                    onChange={(e) => setCreating((c) => ({ ...c, name: e.target.value }))}
                                    onKeyDown={(e) => e.key === 'Escape' && setCreating(null)}
                                    maxLength={60}
                                    placeholder="e.g. EU buyer"
                                    className="input"
                                />
                            </div>
                            <div>
                                <label htmlFor="new-template-source" className="field-label">Start from</label>
                                <select
                                    id="new-template-source"
                                    value={creating.copyFrom}
                                    onChange={(e) => setCreating((c) => ({ ...c, copyFrom: e.target.value }))}
                                    className="input"
                                >
                                    {templates.map((t) => (
                                        <option key={t.id ?? 'standard'} value={t.id ?? ''}>{t.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div className="flex gap-2">
                                <button type="submit" disabled={busy || !creating.name.trim()} className="btn btn-primary">
                                    {busy ? <Loader className="animate-spin" /> : <Plus />}
                                    Create
                                </button>
                                <button type="button" onClick={() => setCreating(null)} className="btn btn-ghost btn-icon" aria-label="Cancel">
                                    <X />
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </section>

            {message && (
                <div className={`note ${message.type === 'success' ? 'note-success' : 'note-error'}`} role={message.type === 'success' ? 'status' : 'alert'}>
                    {message.type === 'success' ? <Check /> : <AlertCircle />}
                    <span>{message.text}</span>
                </div>
            )}

            <TemplateEditor
                key={selected.id ?? 'standard'}
                saved={selected}
                refreshProfile={refreshProfile}
                onDirtyChange={setEditorDirty}
                onMessage={setMessage}
                onDuplicate={() => {
                    setMessage(null);
                    setCreating({ name: `${selected.name} copy`.slice(0, 60), copyFrom: selected.id ?? '' });
                }}
                onDeleted={() => selectTemplate(null, { force: true })}
            />

            <PorcelainLinesCard />
        </div>
    );
};

/** The wording of the {{porcelain}} line for Normal / Recycled / Mixed invoices */
const PorcelainLinesCard = () => {
    const porcelain = usePorcelainTexts();
    const [saved, setSaved] = useState(false);

    return (
        <section className="card" aria-labelledby="porcelain-lines-title">
            <div className="card-header">
                <h2 id="porcelain-lines-title" className="heading-sm">Porcelain lines</h2>
                <p className="copy mt-1">
                    The text that {'{{porcelain}}'} prints on FCR Draft, and that PO Processor uses, for invoices with no recycled PO,
                    only recycled POs, or both. {porcelain.scope === 'team' ? 'Shared with your whole team.' : 'Kept in this browser.'}
                    {' '}Leave a box empty to use the site default.
                </p>
            </div>
            <div className="p-5">
                {saved && (
                    <div className="note note-success mb-3" role="status">
                        <Check aria-hidden="true" />
                        <span className="text-[13px]">Saved.</span>
                    </div>
                )}
                <PorcelainTextsEditor
                    key={JSON.stringify(porcelain.custom)}
                    initial={porcelain.custom}
                    fallbacks={porcelain.siteTexts}
                    fallbackName="site default"
                    saveLabel={porcelain.scope === 'team' ? 'Save for team' : 'Save'}
                    onSave={async (values) => {
                        await porcelain.save(values);
                        setSaved(true);
                    }}
                />
            </div>
        </section>
    );
};

/** Editor for one format. Remounted (via key) when another template is selected. */
const TemplateEditor = ({ saved, refreshProfile, onDirtyChange, onMessage, onDuplicate, onDeleted }) => {
    const [name, setName] = useState(saved.name);
    const [template, setTemplate] = useState(saved.template);
    const [dateFormat, setDateFormat] = useState(saved.dateFormat);
    const [serialPadding, setSerialPadding] = useState(saved.serialPadding);
    const [saving, setSaving] = useState(false);
    const textareaRef = useRef(null);

    const isDirty =
        (!saved.isStandard && name.trim() !== saved.name) ||
        template !== saved.template ||
        dateFormat !== saved.dateFormat ||
        serialPadding !== saved.serialPadding;
    const isDefault = !isCustomFormat({ template, dateFormat, serialPadding });

    useEffect(() => {
        onDirtyChange(isDirty);
    }, [isDirty, onDirtyChange]);

    // Unsaved edits are lost when leaving the page: ask first
    useEffect(() => {
        if (!isDirty) return undefined;
        const onBeforeUnload = (e) => {
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [isDirty]);

    const preview = useMemo(
        () => processCSVData([PREVIEW_ROW], { template, dateFormat, serialPadding })[0].formattedText,
        [template, dateFormat, serialPadding]
    );
    const unresolved = useMemo(() => [...new Set(preview.match(/\{\{[^{}]+\}\}/g) || [])], [preview]);

    // Insert text at the cursor (or replace the selection) and keep focus in the editor
    const insertAtCursor = (text) => {
        const el = textareaRef.current;
        if (!el) {
            setTemplate((t) => t + text);
            return;
        }
        const start = el.selectionStart ?? template.length;
        const end = el.selectionEnd ?? template.length;
        const next = template.slice(0, start) + text + template.slice(end);
        setTemplate(next);
        requestAnimationFrame(() => {
            el.focus();
            el.setSelectionRange(start + text.length, start + text.length);
        });
    };

    const handleSave = async () => {
        setSaving(true);
        onMessage(null);
        try {
            const format = toPayload({ template, dateFormat, serialPadding });
            if (saved.isStandard) {
                await organizationsApi.updateFormat(format);
            } else {
                await organizationsApi.updateTemplate(saved.id, { name: name.trim(), ...format });
            }
            await refreshProfile();
            onMessage({ type: 'success', text: `“${saved.isStandard ? saved.name : name.trim()}” saved. New uploads that use it get the new text.` });
        } catch (err) {
            onMessage({ type: 'error', text: err.message || 'Failed to save the format' });
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!window.confirm(`Delete the template “${saved.name}”? Saved projects keep their text.`)) return;
        setSaving(true);
        onMessage(null);
        try {
            await organizationsApi.deleteTemplate(saved.id);
            await refreshProfile();
            onDirtyChange(false);
            onDeleted();
            onMessage({ type: 'success', text: `Template “${saved.name}” deleted.` });
        } catch (err) {
            onMessage({ type: 'error', text: err.message || 'Failed to delete the template' });
            setSaving(false);
        }
    };

    const handleResetToDefault = () => {
        setTemplate(DEFAULT_FCR_FORMAT.template);
        setDateFormat(DEFAULT_FCR_FORMAT.dateFormat);
        setSerialPadding(DEFAULT_FCR_FORMAT.serialPadding);
        onMessage(null);
    };

    const handleDiscard = () => {
        setName(saved.name);
        setTemplate(saved.template);
        setDateFormat(saved.dateFormat);
        setSerialPadding(saved.serialPadding);
        onMessage(null);
    };

    return (
        <section className="card" aria-labelledby="fcr-format-title">
            <div className="card-header flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                    {saved.isStandard ? (
                        <>
                            <h2 id="fcr-format-title" className="heading-sm">Standard format</h2>
                            <p className="copy mt-1">
                                The text generated for every box. Add, remove or reorder lines, change labels and fixed
                                values, and pick how dates and serials look.
                            </p>
                        </>
                    ) : (
                        <div className="max-w-sm">
                            <label id="fcr-format-title" htmlFor="fcr-template-name" className="field-label">Template name</label>
                            <input
                                id="fcr-template-name"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                maxLength={60}
                                className="input"
                            />
                        </div>
                    )}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {!isDefault && <span className="badge badge-blue">Custom</span>}
                    <button type="button" onClick={onDuplicate} disabled={saving} className="btn btn-ghost btn-sm">
                        <Copy /> Duplicate
                    </button>
                    {!saved.isStandard && (
                        <button type="button" onClick={handleDelete} disabled={saving} className="btn btn-ghost btn-sm text-danger hover:text-danger">
                            <Trash2 /> Delete
                        </button>
                    )}
                </div>
            </div>

            <div className="grid gap-6 p-5 lg:grid-cols-2">
                {/* Editor */}
                <div className="min-w-0 space-y-4">
                    <div>
                        <div className="mb-1.5 flex items-center justify-between">
                            <label htmlFor="fcr-template" className="field-label mb-0">Template</label>
                            <span className="tabular font-mono text-[11px] text-fg-subtle">
                                {template.split('\n').length} lines
                            </span>
                        </div>
                        <textarea
                            id="fcr-template"
                            ref={textareaRef}
                            value={template}
                            onChange={(e) => setTemplate(e.target.value)}
                            spellCheck={false}
                            rows={14}
                            maxLength={4000}
                            className="input resize-y font-mono text-[12.5px] leading-6"
                        />
                        <p className="mt-1.5 text-[12px] text-fg-subtle">
                            Press Enter for a new line. Text outside <code className="text-fg-muted">{'{{ }}'}</code> is printed as written.
                        </p>
                    </div>

                    <div>
                        <p className="field-label">Insert a field</p>
                        <div className="flex flex-wrap gap-1.5">
                            {FCR_FIELDS.map((f) => (
                                <button
                                    key={f.key}
                                    type="button"
                                    onClick={() => insertAtCursor(`{{${f.key}}}`)}
                                    title={f.hint || (f.column ? `From column "${f.column}"` : 'Box number (1, 2, 3…)')}
                                    className="badge badge-outline cursor-pointer font-mono text-[11px] font-normal transition-colors hover:border-border-strong hover:text-fg"
                                >
                                    {`{{${f.key}}}`}
                                </button>
                            ))}
                        </div>
                        <p className="mt-2 flex gap-1.5 text-[12px] text-fg-subtle">
                            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>
                                Any other column in your sheet works too — type its exact header, for example{' '}
                                <code className="text-fg-muted">{'{{Net Weight}}'}</code>.
                            </span>
                        </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label htmlFor="fcr-date-format" className="field-label">Date format</label>
                            <select
                                id="fcr-date-format"
                                value={dateFormat}
                                onChange={(e) => setDateFormat(e.target.value)}
                                className="input font-mono text-[13px]"
                            >
                                {DATE_FORMATS.map((f) => (
                                    <option key={f} value={f}>{f}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor="fcr-serial-padding" className="field-label">EXP serial digits</label>
                            <select
                                id="fcr-serial-padding"
                                value={serialPadding}
                                onChange={(e) => setSerialPadding(Number(e.target.value))}
                                className="input font-mono text-[13px]"
                            >
                                {PADDING_OPTIONS.map((n) => (
                                    <option key={n} value={n}>
                                        {n === 0 ? 'No padding (123)' : `${n} digits (${'123'.padStart(n, '0')})`}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                {/* Live preview */}
                <div className="min-w-0">
                    <p className="field-label">Preview</p>
                    <div className="overflow-hidden rounded-lg border border-border">
                        <div className="flex items-center justify-between border-b border-border bg-bg-subtle px-4 py-2">
                            <span className="font-mono text-xs text-fg-subtle">Sample row · Invoice 5001</span>
                        </div>
                        <pre className="min-h-[18rem] whitespace-pre-wrap break-words bg-surface p-4 font-mono text-[12.5px] leading-6 text-fg">
                            {preview || ' '}
                        </pre>
                    </div>
                    {unresolved.length > 0 && (
                        <div className="note note-warning mt-3" role="status">
                            <AlertCircle aria-hidden="true" />
                            <span>
                                Not a built-in field: <span className="font-mono">{unresolved.join(', ')}</span>.
                                It is filled from a column with that exact name in your sheet; otherwise it stays as typed.
                            </span>
                        </div>
                    )}
                </div>
            </div>

            <div className="card-footer flex flex-wrap items-center justify-between gap-3">
                <p className="text-[13px] text-fg-muted">
                    Applies to data you process from now on. Saved projects keep their text.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={handleResetToDefault}
                        disabled={isDefault || saving}
                        className="btn btn-ghost btn-sm"
                    >
                        <RotateCcw /> Reset to default
                    </button>
                    {isDirty && (
                        <button type="button" onClick={handleDiscard} disabled={saving} className="btn btn-secondary btn-sm">
                            Discard
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleSave}
                        disabled={!isDirty || saving || !template.trim() || (!saved.isStandard && !name.trim())}
                        className="btn btn-primary btn-sm"
                    >
                        {saving ? <Loader className="animate-spin" /> : <Save />}
                        {saving ? 'Saving…' : 'Save format'}
                    </button>
                </div>
            </div>
        </section>
    );
};

export default FcrFormatSection;
