// src/pages/DataFormatter/DataFormatterPage.jsx - Data Formatter: paste a list (invoice numbers, PO numbers…),
// get it back in the shape you need. Works in the browser only, no account needed.
// The options are the user's to change, and saved on this device (also as named presets).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeftRight, Check, ClipboardPaste, Copy, Download, RotateCcw, Save, Trash2, X } from 'lucide-react';
import {
    BUILT_IN_PRESETS, CASE_OPTIONS, DEFAULT_SETTINGS, JOIN_OPTIONS, SORT_OPTIONS, SPLIT_OPTIONS, format,
} from '../../utils/dataFormatter';

const KEYS = { settings: 'data-formatter:settings', presets: 'data-formatter:presets', autoCopy: 'data-formatter:auto-copy' };
const MAX_PRESETS = 12;

const readJson = (key, fallback) => {
    try {
        const raw = localStorage.getItem(key);
        return raw === null ? fallback : JSON.parse(raw);
    } catch {
        return fallback;
    }
};
const writeJson = (key, value) => {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        /* private mode: nothing to keep */
    }
};

const copyText = async (text) => {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch {
        // Older browsers, or no permission: select a hidden box and copy from it
        const box = document.createElement('textarea');
        box.value = text;
        box.setAttribute('readonly', '');
        box.style.position = 'fixed';
        box.style.opacity = '0';
        document.body.appendChild(box);
        box.select();
        const ok = document.execCommand('copy');
        box.remove();
        return ok;
    }
};

const sameSettings = (a, b) => JSON.stringify({ ...DEFAULT_SETTINGS, ...a }) === JSON.stringify({ ...DEFAULT_SETTINGS, ...b });

const Field = ({ id, label, hint, children }) => (
    <div>
        <label htmlFor={id} className="field-label">{label}</label>
        {children}
        {hint && <p className="mt-1 text-[12px] text-fg-subtle">{hint}</p>}
    </div>
);

const Select = ({ id, value, onChange, options }) => (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="input">
        {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
);

const Check2 = ({ id, checked, onChange, label, hint }) => (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 text-sm">
        <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5" />
        <span>
            {label}
            {hint && <span className="block text-[12px] text-fg-subtle">{hint}</span>}
        </span>
    </label>
);

const DataFormatterPage = () => {
    const [input, setInput] = useState('');
    const [settings, setSettings] = useState(() => ({ ...DEFAULT_SETTINGS, ...readJson(KEYS.settings, {}) }));
    const [presets, setPresets] = useState(() => {
        const saved = readJson(KEYS.presets, []);
        return Array.isArray(saved) ? saved.filter((p) => p && typeof p.name === 'string' && p.settings) : [];
    });
    const [autoCopy, setAutoCopy] = useState(() => readJson(KEYS.autoCopy, true));
    const [presetName, setPresetName] = useState('');
    const [copied, setCopied] = useState(null); // 'auto' | 'manual' | 'failed'
    const [notice, setNotice] = useState(null);
    const pendingCopy = useRef(false);
    const copiedTimer = useRef(null);

    const result = useMemo(() => format(input, settings), [input, settings]);

    useEffect(() => writeJson(KEYS.settings, settings), [settings]);
    useEffect(() => writeJson(KEYS.presets, presets), [presets]);
    useEffect(() => writeJson(KEYS.autoCopy, autoCopy), [autoCopy]);
    useEffect(() => () => clearTimeout(copiedTimer.current), []);

    const flash = (state) => {
        setCopied(state);
        clearTimeout(copiedTimer.current);
        copiedTimer.current = setTimeout(() => setCopied(null), 2200);
    };

    const copy = async (how) => {
        if (!result.output) return;
        flash((await copyText(result.output)) ? how : 'failed');
    };

    // After a paste, copy the new result (the old site did this too)
    useEffect(() => {
        if (!pendingCopy.current) return;
        pendingCopy.current = false;
        if (autoCopy && result.output) copy('auto');
        // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the result changes after a paste
    }, [result.output]);

    const set = (key) => (value) => setSettings((s) => ({ ...s, [key]: value }));
    const text = (key) => (e) => set(key)(e.target.value);

    const allPresets = [...BUILT_IN_PRESETS.map((p) => ({ ...p, builtIn: true })), ...presets.map((p) => ({ ...p, id: `mine:${p.name}` }))];
    const activePreset = allPresets.find((p) => sameSettings(p.settings, settings));
    const changedFromDefault = !sameSettings(settings, DEFAULT_SETTINGS);

    const savePreset = (e) => {
        e.preventDefault();
        const name = presetName.trim().replace(/\s+/g, ' ').slice(0, 30);
        if (!name) return;
        if (BUILT_IN_PRESETS.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
            setNotice({ type: 'error', text: `“${name}” is a built-in name. Pick another.` });
            return;
        }
        const exists = presets.some((p) => p.name.toLowerCase() === name.toLowerCase());
        if (!exists && presets.length >= MAX_PRESETS) {
            setNotice({ type: 'error', text: `You can keep up to ${MAX_PRESETS} presets. Delete one first.` });
            return;
        }
        setPresets((list) => [...list.filter((p) => p.name.toLowerCase() !== name.toLowerCase()), { name, settings }]);
        setPresetName('');
        setNotice({ type: 'success', text: exists ? `“${name}” updated.` : `“${name}” saved on this device.` });
    };

    const download = () => {
        const url = URL.createObjectURL(new Blob([result.output], { type: 'text/plain;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'formatted-list.txt';
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const pasteFromClipboard = async () => {
        try {
            const pasted = await navigator.clipboard.readText();
            pendingCopy.current = true;
            setInput(pasted);
        } catch {
            setNotice({ type: 'error', text: 'Your browser didn’t allow reading the clipboard. Click the box and press Ctrl+V instead.' });
        }
    };

    const joinCustom = settings.join === 'custom';
    const splitCustom = settings.split === 'custom';

    return (
        <div>
            <div className="border-b border-border">
                <div className="container-page py-10">
                    <p className="label-mono mb-2">Tool</p>
                    <h1 className="heading-lg">Data Formatter</h1>
                    <p className="copy mt-2 max-w-2xl">
                        Paste a list of invoice or PO numbers, one per line or separated by spaces, and get it back as a clean
                        comma list, or in any shape you set below. Nothing leaves your browser.
                    </p>
                </div>
            </div>

            <div className="container-page space-y-6 py-8">
                {notice && (
                    <div className={`note ${notice.type === 'success' ? 'note-success' : 'note-error'}`} role={notice.type === 'success' ? 'status' : 'alert'}>
                        {notice.type === 'success' ? <Check aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}
                        <span className="flex-1">{notice.text}</span>
                        <button type="button" onClick={() => setNotice(null)} className="btn btn-ghost btn-sm btn-icon" aria-label="Dismiss"><X /></button>
                    </div>
                )}

                <div className="grid gap-6 lg:grid-cols-2">
                    {/* Input */}
                    <section className="card flex flex-col p-5" aria-labelledby="df-in">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <label id="df-in" htmlFor="df-input" className="text-sm font-medium">Input data (paste your list here)</label>
                            <div className="flex gap-1">
                                <button type="button" onClick={pasteFromClipboard} className="btn btn-ghost btn-sm"><ClipboardPaste /> Paste</button>
                                <button type="button" onClick={() => setInput('')} disabled={!input} className="btn btn-ghost btn-sm"><X /> Clear</button>
                            </div>
                        </div>
                        <textarea
                            id="df-input"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            onPaste={() => { pendingCopy.current = true; }}
                            rows={12}
                            spellCheck={false}
                            placeholder={'CTG3000196\nCTG2999089\nCTG2997652\n\nor: CTG3000196 CTG2999089 CTG2997652'}
                            className="input flex-1 font-mono"
                        />
                        <p className="tabular mt-2 text-[12px] text-fg-subtle">
                            {result.found} {result.found === 1 ? 'item' : 'items'} found
                        </p>
                    </section>

                    {/* Output */}
                    <section className="card flex flex-col p-5" aria-labelledby="df-out">
                        <div className="mb-3 flex items-center justify-between gap-2">
                            <label id="df-out" htmlFor="df-output" className="text-sm font-medium">Formatted output</label>
                            <div className="flex gap-1">
                                <button type="button" onClick={() => { setInput(result.output); }} disabled={!result.output} className="btn btn-ghost btn-sm" title="Put the result back in the input box">
                                    <ArrowLeftRight /> Use as input
                                </button>
                                <button type="button" onClick={download} disabled={!result.output} className="btn btn-ghost btn-sm"><Download /> .txt</button>
                            </div>
                        </div>
                        <textarea
                            id="df-output"
                            value={result.output}
                            readOnly
                            rows={12}
                            spellCheck={false}
                            placeholder="The formatted list shows up here"
                            onFocus={(e) => e.target.select()}
                            className="input flex-1 font-mono"
                        />
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                            <p className="tabular text-[12px] text-fg-subtle" aria-live="polite">
                                {result.items.length} in the result
                                {result.removed > 0 && <> · {result.removed} repeated removed</>}
                                {result.filtered > 0 && <> · {result.filtered} left out</>}
                            </p>
                            <button type="button" onClick={() => copy('manual')} disabled={!result.output} className="btn btn-primary btn-sm">
                                {copied === 'auto' || copied === 'manual' ? <Check /> : <Copy />}
                                {copied === 'auto' ? 'Copied automatically' : copied === 'manual' ? 'Copied' : copied === 'failed' ? 'Copy failed' : 'Copy to clipboard'}
                            </button>
                        </div>
                        {result.duplicates.length > 0 && (
                            <p className="mt-3 text-[12px] text-fg-muted">
                                <span className="font-medium text-fg">Repeated:</span>{' '}
                                <span className="font-mono">{result.duplicates.slice(0, 8).join(', ')}{result.duplicates.length > 8 ? ` and ${result.duplicates.length - 8} more` : ''}</span>
                            </p>
                        )}
                    </section>
                </div>

                {/* Customize */}
                <section className="card" aria-labelledby="df-options">
                    <div className="card-header flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h2 id="df-options" className="heading-sm">Customize</h2>
                            <p className="copy mt-1">Choose how the list is cut, cleaned and joined. Your choices stay on this device.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-3">
                            <Check2 id="df-auto" checked={autoCopy} onChange={setAutoCopy} label="Copy automatically after pasting" />
                            <button
                                type="button"
                                onClick={() => setSettings(DEFAULT_SETTINGS)}
                                disabled={!changedFromDefault}
                                className="btn btn-ghost btn-sm"
                            >
                                <RotateCcw /> Reset
                            </button>
                        </div>
                    </div>

                    {/* Presets */}
                    <div className="border-b border-border p-5">
                        <p className="field-label">Presets</p>
                        <div className="flex flex-wrap items-center gap-2">
                            {allPresets.map((p) => {
                                const active = activePreset?.id === p.id;
                                return (
                                    <span key={p.id} className={`inline-flex items-center overflow-hidden rounded-md border text-[13px] ${active ? 'border-fg bg-bg-subtle' : 'border-border'}`}>
                                        <button
                                            type="button"
                                            aria-pressed={active}
                                            onClick={() => setSettings({ ...DEFAULT_SETTINGS, ...p.settings })}
                                            className={`px-2.5 py-1 transition-colors hover:text-fg ${active ? 'font-medium text-fg' : 'text-fg-muted'}`}
                                        >
                                            {p.name}
                                        </button>
                                        {!p.builtIn && (
                                            <button
                                                type="button"
                                                onClick={() => setPresets((list) => list.filter((x) => x.name !== p.name))}
                                                className="border-l border-border px-1.5 py-1.5 text-fg-subtle transition-colors hover:text-danger"
                                                aria-label={`Delete preset ${p.name}`}
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </span>
                                );
                            })}
                        </div>
                        <form onSubmit={savePreset} className="mt-3 flex flex-wrap items-center gap-2">
                            <label htmlFor="df-preset" className="sr-only">Name for the preset</label>
                            <input
                                id="df-preset"
                                value={presetName}
                                onChange={(e) => setPresetName(e.target.value)}
                                maxLength={30}
                                placeholder="Name this setup, e.g. Customs list"
                                className="input h-8 w-64 py-0"
                            />
                            <button type="submit" disabled={!presetName.trim()} className="btn btn-secondary btn-sm"><Save /> Save current setup</button>
                        </form>
                    </div>

                    <div className="grid gap-x-6 gap-y-5 p-5 md:grid-cols-2 xl:grid-cols-3">
                        <Field id="df-split" label="Cut the list at" hint={SPLIT_OPTIONS.find((o) => o.id === settings.split)?.hint}>
                            <Select id="df-split" value={settings.split} onChange={set('split')} options={SPLIT_OPTIONS} />
                            {splitCustom && (
                                <input aria-label="Separator to cut at" value={settings.customSplit} onChange={text('customSplit')} placeholder="e.g. /" className="input mt-2 font-mono" />
                            )}
                        </Field>
                        <Field id="df-join" label="Join with" hint={joinCustom ? undefined : `Looks like: ${JOIN_OPTIONS.find((o) => o.id === settings.join)?.example}`}>
                            <Select id="df-join" value={settings.join} onChange={set('join')} options={JOIN_OPTIONS} />
                            {joinCustom && (
                                <input aria-label="Text between items" value={settings.customJoin} onChange={text('customJoin')} placeholder="e.g.  /  " className="input mt-2 font-mono" />
                            )}
                        </Field>
                        <Field id="df-perline" label="Items per line" hint="0 keeps everything on one line.">
                            <input id="df-perline" type="number" min={0} max={1000} step={1} inputMode="numeric" value={settings.perLine} onChange={text('perLine')} className="input tabular w-28" />
                        </Field>

                        <Field id="df-wl" label="Around each item">
                            <div className="flex items-center gap-2">
                                <input id="df-wl" aria-label="Text before each item" value={settings.wrapLeft} onChange={text('wrapLeft')} placeholder="before" className="input font-mono" />
                                <span className="text-fg-subtle">item</span>
                                <input aria-label="Text after each item" value={settings.wrapRight} onChange={text('wrapRight')} placeholder="after" className="input font-mono" />
                            </div>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {[['none', '', ''], ["'a'", "'", "'"], ['"a"', '"', '"'], ['(a)', '(', ')'], ['[a]', '[', ']']].map(([label, l, r]) => (
                                    <button key={label} type="button" onClick={() => setSettings((s) => ({ ...s, wrapLeft: l, wrapRight: r }))} className="rounded border border-border px-2 py-0.5 font-mono text-[12px] text-fg-muted transition-colors hover:border-border-strong hover:text-fg">
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </Field>
                        <Field id="df-prefix" label="Add to each item" hint="Goes inside the quotes: prefix, then the item, then suffix.">
                            <div className="flex items-center gap-2">
                                <input id="df-prefix" aria-label="Prefix" value={settings.prefix} onChange={text('prefix')} placeholder="prefix" className="input font-mono" />
                                <span className="text-fg-subtle">item</span>
                                <input aria-label="Suffix" value={settings.suffix} onChange={text('suffix')} placeholder="suffix" className="input font-mono" />
                            </div>
                        </Field>
                        <Field id="df-start" label="Around the whole list" hint="For example ( and ) for a SQL list.">
                            <div className="flex items-center gap-2">
                                <input id="df-start" aria-label="Text at the very start" value={settings.startWith} onChange={text('startWith')} placeholder="start" className="input font-mono" />
                                <span className="text-fg-subtle">list</span>
                                <input aria-label="Text at the very end" value={settings.finalStop} onChange={text('finalStop')} placeholder="end" className="input font-mono" />
                            </div>
                        </Field>

                        <Field id="df-case" label="Letters">
                            <Select id="df-case" value={settings.letterCase} onChange={set('letterCase')} options={CASE_OPTIONS} />
                        </Field>
                        <Field id="df-sort" label="Order">
                            <Select id="df-sort" value={settings.sort} onChange={set('sort')} options={SORT_OPTIONS} />
                        </Field>
                        <div className="space-y-3 self-end">
                            <Check2 id="df-dedupe" checked={settings.dedupe} onChange={set('dedupe')} label="Remove repeated items" hint="CTG1 and ctg1 count as the same." />
                            <Check2 id="df-trim" checked={settings.trimEdges} onChange={set('trimEdges')} label="Clean quotes and brackets" hint="Takes “ ” ( ) and a trailing comma off each item." />
                        </div>

                        <Field id="df-only" label="Keep only items containing" hint="Leave empty to keep all.">
                            <input id="df-only" value={settings.onlyContaining} onChange={text('onlyContaining')} placeholder="e.g. CTG" className="input font-mono" />
                        </Field>
                        <Field id="df-drop" label="Leave out items containing" hint="Leave empty to keep all.">
                            <input id="df-drop" value={settings.removeContaining} onChange={text('removeContaining')} placeholder="e.g. TEST" className="input font-mono" />
                        </Field>
                    </div>
                </section>
            </div>
        </div>
    );
};

export default DataFormatterPage;
