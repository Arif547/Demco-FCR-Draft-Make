// src/pages/PoProcessor/PoProcessorPage.jsx - PO Data Processor: paste or upload, results update as you go
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    Upload, FileSpreadsheet, Check, Copy, Download, AlertCircle, AlertTriangle, RotateCcw, X, Info, Users, Pencil,
} from 'lucide-react';
import { Link } from 'react-router';
import {
    loadPoFile, parsePastedPoLines, parsePastedRecycled, processPOs, toTsv, downloadCsv, downloadExcel,
} from '../../utils/poProcessor';
import {
    RECYCLED_STORAGE_KEY as RECYCLED_KEY, KIND_BADGE, KIND_LABELS, KIND_RULES, PORCELAIN_KINDS, parseRecycledList,
} from '../../utils/porcelain';
import { useAuth } from '../../context/AuthContext';
import useTeamRecycled, { listToText } from '../../hooks/useTeamRecycled';
import usePorcelainTexts from '../../hooks/usePorcelainTexts';
import PorcelainTextsEditor from '../../components/porcelain/PorcelainTextsEditor';

const TYPE_BADGE = { Normal: '', Recycled: 'badge-green', Mixed: 'badge-amber' };
const HEADER_KEY = 'po-processor:copy-header';

const readStored = (key, fallback) => {
    try {
        const v = localStorage.getItem(key);
        return v === null ? fallback : v;
    } catch {
        return fallback;
    }
};
const store = (key, value) => {
    try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
    } catch {
        /* private mode: nothing to keep */
    }
};

/** Parse pasted text without throwing */
const tryParse = (parse, text) => {
    try {
        return { data: parse(text), error: null };
    } catch (err) {
        return { data: null, error: err.message };
    }
};

const InputCard = ({
    id, step, title, hint, sample, placeholder, text, onText, onClear, parsed, file, error, onFile, onRemoveFile, footer, rowsLabel,
}) => {
    const [dragging, setDragging] = useState(false);
    const data = file || parsed.data;
    const shownError = error || (!file && parsed.error);

    return (
        <div
            className={`card flex flex-col p-5 transition-shadow ${dragging ? 'shadow-[var(--ring)]' : ''}`}
            onDragOver={(e) => {
                if (![...e.dataTransfer.types].includes('Files')) return;
                e.preventDefault();
                setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
                const f = e.dataTransfer.files?.[0];
                setDragging(false);
                if (!f) return;
                e.preventDefault();
                onFile(f);
            }}
        >
            <div className="mb-3 flex items-start justify-between gap-3">
                <div>
                    <p className="label-mono mb-1">Step {step}</p>
                    <h2 className="heading-sm">{title}</h2>
                    <p className="mt-1 text-[13px] text-fg-muted">{hint}</p>
                </div>
                <a href={sample} download className="btn btn-ghost btn-sm shrink-0" title="Download an example file">
                    <Download /> Sample
                </a>
            </div>

            {file ? (
                <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-border bg-bg-subtle px-4 py-8 text-center">
                    <span className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface shadow-sm" aria-hidden="true">
                        <FileSpreadsheet className="h-4 w-4 text-fg" />
                    </span>
                    <span className="max-w-full truncate text-sm font-medium text-fg">{file.fileName}</span>
                    <span className="badge badge-green mt-3">
                        <Check aria-hidden="true" />
                        <span className="tabular">{file.rows.length}</span> {rowsLabel} loaded
                    </span>
                    <button type="button" onClick={onRemoveFile} className="btn btn-ghost btn-sm mt-3">
                        <X /> Remove file and paste instead
                    </button>
                </div>
            ) : (
                <>
                    <label htmlFor={`${id}-text`} className="sr-only">{title}: paste here</label>
                    <textarea
                        id={`${id}-text`}
                        value={text}
                        onChange={(e) => onText(e.target.value)}
                        placeholder={placeholder}
                        rows={9}
                        spellCheck={false}
                        className="input flex-1 resize-y font-mono text-[12.5px] leading-5"
                    />
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                        <span className="min-h-[1.5rem] text-fg-muted">
                            {data ? (
                                <span className="inline-flex items-center gap-1.5 text-success">
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span className="tabular">{data.rows.length}</span> {rowsLabel} read
                                </span>
                            ) : (
                                'Copy the cells in Excel and paste them here'
                            )}
                        </span>
                        <span className="flex items-center gap-1">
                            {text && (
                                <button type="button" onClick={() => (onClear ? onClear() : onText(''))} className="btn btn-ghost btn-sm">
                                    <X /> Clear
                                </button>
                            )}
                            <label className="btn btn-secondary btn-sm relative cursor-pointer has-[input:focus-visible]:shadow-[var(--ring)]">
                                <Upload /> Upload file
                                <input
                                    id={id}
                                    type="file"
                                    accept=".csv,.xlsx,.xls"
                                    onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        e.target.value = '';
                                        if (f) onFile(f);
                                    }}
                                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                                />
                            </label>
                        </span>
                    </div>
                </>
            )}

            {data?.note && (
                <p className="mt-2 flex items-center gap-1.5 text-[12px] text-fg-muted">
                    <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {data.note}
                </p>
            )}
            {data && !file && data.headers && (
                <p className="mt-1 truncate text-[12px] text-fg-subtle">Reading {data.headers.join(', ')}</p>
            )}
            {footer}

            {shownError && (
                <div className="note note-error mt-3" role="alert">
                    <AlertCircle />
                    <p className="text-[13px]">{shownError}</p>
                </div>
            )}
        </div>
    );
};

const sinceLabel = (iso) => {
    if (!iso) return '';
    const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} h ago`;
    return new Date(iso).toLocaleDateString();
};

/** Under the recycled list: is it shared with the team, saving, or only on this computer? */
const TeamListStatus = ({ team, loggedIn, hasText }) => {
    const line = 'mt-2 flex flex-wrap items-center gap-1.5 text-[12px]';
    if (!loggedIn) {
        return (
            <p className={`${line} text-fg-subtle`}>
                <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {hasText ? 'Saved on this computer.' : 'Kept on this computer.'}{' '}
                <Link to="/login" className="text-fg underline-offset-4 hover:underline">Log in</Link> to share the list with your team.
            </p>
        );
    }
    if (team.status === 'loading') {
        return (
            <p className={`${line} text-fg-subtle`} role="status">
                <span className="spinner h-3 w-3" aria-hidden="true" /> Loading your team’s list…
            </p>
        );
    }
    if (team.status === 'saving') {
        return (
            <p className={`${line} text-fg-subtle`} role="status">
                <span className="spinner h-3 w-3" aria-hidden="true" /> Saving for your team…
            </p>
        );
    }
    if (team.status === 'error') {
        return (
            <p className={`${line} text-danger`} role="alert">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Couldn’t reach your team’s list ({team.error}). It is saved on this computer for now.
                <button type="button" onClick={team.reload} className="font-medium underline underline-offset-4">
                    Try again
                </button>
            </p>
        );
    }
    return (
        <p className={`${line} text-fg-muted`} role="status">
            <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Shared with your team
            {team.updatedAt && ' '}
            {team.updatedAt && (
                <span className="text-fg-subtle">
                    · saved {sinceLabel(team.updatedAt)}{team.updatedBy ? ` by ${team.updatedBy}` : ''}
                </span>
            )}
        </p>
    );
};

const PoProcessorPage = () => {
    // Step 1: PO lines, pasted or from a file
    const [poText, setPoText] = useState('');
    const [poFile, setPoFile] = useState(null);
    // Step 2: recycled POs. Logged in, the list is the team's (kept on the server);
    // a copy stays on this computer so it also works logged out.
    const [recycledText, setRecycledText] = useState(() => readStored(RECYCLED_KEY, ''));
    const { isAuthenticated } = useAuth();
    const team = useTeamRecycled(isAuthenticated);
    const porcelain = usePorcelainTexts();
    const [editingTexts, setEditingTexts] = useState(false);
    // The list as last loaded from or saved to the team; null until the first load
    const syncedRef = useRef(null);
    const { status: teamStatus, list: teamList, save: saveTeamList } = team;
    const [errors, setErrors] = useState({ po: null, recycled: null });
    const [typeFilter, setTypeFilter] = useState('All');
    const [copyHeader, setCopyHeader] = useState(() => readStored(HEADER_KEY, '1') === '1');
    const [copied, setCopied] = useState(false);
    const copiedTimer = useRef(null);
    useEffect(() => () => clearTimeout(copiedTimer.current), []);

    useEffect(() => {
        store(RECYCLED_KEY, recycledText.trim() ? recycledText : null);
    }, [recycledText]);

    // First load of the team list: show it in the box
    useEffect(() => {
        if (teamStatus !== 'ready' || !teamList || syncedRef.current !== null) return;
        syncedRef.current = listToText(teamList);
        setRecycledText(syncedRef.current);
    }, [teamStatus, teamList]);

    // Edits go to the team a moment after you stop typing
    useEffect(() => {
        if (!isAuthenticated || syncedRef.current === null) return undefined;
        const list = parseRecycledList(recycledText);
        if (listToText(list) === syncedRef.current) return undefined;
        const t = setTimeout(async () => {
            const saved = await saveTeamList(list);
            if (saved) syncedRef.current = listToText(saved.list);
        }, 800);
        return () => clearTimeout(t);
    }, [recycledText, isAuthenticated, saveTeamList]);

    const clearRecycled = () => {
        if (
            isAuthenticated &&
            recycledText.trim() &&
            !window.confirm('Clear the recycled PO list for your whole team? Everyone will see an empty list.')
        ) {
            return;
        }
        setRecycledText('');
    };

    const poPaste = useMemo(() => tryParse(parsePastedPoLines, poText), [poText]);
    const recycledPaste = useMemo(() => tryParse(parsePastedRecycled, recycledText), [recycledText]);

    const poData = poFile || poPaste.data;
    const recycledData = recycledPaste.data;

    const loadFile = (kind) => async (file) => {
        setErrors((e) => ({ ...e, [kind]: null }));
        try {
            const loaded = await loadPoFile(file, kind);
            if (kind === 'po') {
                setPoFile(loaded);
            } else {
                // Put the file's POs in the list so they are kept for next time
                setRecycledText(loaded.rows.map((r) => r.PO).filter(Boolean).join('\n'));
            }
        } catch (err) {
            setErrors((e) => ({ ...e, [kind]: `${file.name}: ${err.message}` }));
        }
    };

    // Results update as soon as both inputs are there
    const result = useMemo(
        () => (poData && recycledData ? processPOs(poData.rows, recycledData.rows, porcelain.texts) : null),
        [poData, recycledData, porcelain.texts]
    );

    useEffect(() => setTypeFilter('All'), [result]);

    const shown = useMemo(() => {
        if (!result) return [];
        if (typeFilter === 'All') return result.rows;
        return result.rows.filter((r) => r.Type === typeFilter);
    }, [result, typeFilter]);

    const copyTable = async () => {
        try {
            await navigator.clipboard.writeText(toTsv(result.rows, { header: copyHeader }));
            setCopied(true);
            clearTimeout(copiedTimer.current);
            copiedTimer.current = setTimeout(() => setCopied(false), 2000);
        } catch {
            alert('Copy didn’t work in this browser. Use Download Excel instead.');
        }
    };

    const reset = () => {
        setPoText('');
        setPoFile(null);
        setErrors({ po: null, recycled: null });
    };

    return (
        <div className="container-page py-10">
            <div className="flex flex-wrap items-end justify-between gap-6">
                <div>
                    <h1 className="heading-lg mb-2">PO Processor</h1>
                    <p className="copy max-w-2xl">
                        Paste your PO lines and your recycled PO numbers. Each invoice gets its porcelain description
                        and all its PO numbers and goods on one line. Copy the result straight back into Excel.
                    </p>
                </div>
                {(poText || poFile) && (
                    <button type="button" onClick={reset} className="btn btn-ghost btn-sm">
                        <RotateCcw /> Clear PO lines
                    </button>
                )}
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-2">
                <InputCard
                    id="po-file"
                    step={1}
                    title="PO lines"
                    hint={<>Columns <span className="font-mono text-[12px] text-fg">Invoice, PO, Goods</span>, with or without the header row</>}
                    sample="/samples/PO_Data_Sample.csv"
                    placeholder={'Invoice\tPO\tGoods\n5001\tPO-10001\tPorcelain Dinner Set\n5001\tPO-10002\tPorcelain Side Plates\n5002\tPO-10003\tPorcelain Mugs'}
                    text={poText}
                    onText={(v) => { setPoText(v); setErrors((e) => ({ ...e, po: null })); }}
                    parsed={poPaste}
                    file={poFile}
                    error={errors.po}
                    onFile={loadFile('po')}
                    onRemoveFile={() => setPoFile(null)}
                    rowsLabel="lines"
                />
                <InputCard
                    id="recycled-file"
                    step={2}
                    title="Recycled POs"
                    hint="One PO number per line, or separated by commas"
                    sample="/samples/Recycled_POs_Sample.csv"
                    placeholder={'PO-10002\nPO-10003\nPO-10004'}
                    text={recycledText}
                    onText={(v) => { setRecycledText(v); setErrors((e) => ({ ...e, recycled: null })); }}
                    parsed={recycledPaste}
                    file={null}
                    error={errors.recycled}
                    onFile={loadFile('recycled')}
                    onRemoveFile={() => {}}
                    rowsLabel="PO numbers"
                    onClear={clearRecycled}
                    footer={<TeamListStatus team={team} loggedIn={isAuthenticated} hasText={Boolean(recycledText.trim())} />}
                />
            </div>

            {!result && (
                <p className="mt-6 text-[13px] text-fg-muted">
                    {poData ? 'Add the recycled PO numbers to see the results.' : recycledData ? 'Add the PO lines to see the results.' : 'Results appear here as soon as both boxes are filled.'}
                </p>
            )}

            {result && (
                <section className="mt-10" aria-labelledby="po-results">
                    <div className="flex flex-wrap items-end justify-between gap-4">
                        <div>
                            <h2 id="po-results" className="heading-md">Results</h2>
                            <p className="mt-1 text-[13px] text-fg-muted">
                                <span className="tabular">{result.rows.length}</span> invoices from{' '}
                                <span className="tabular">{poData.rows.length}</span> PO lines ·{' '}
                                <span className="tabular">{result.recycledCount}</span> recycled PO numbers
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <label className="mr-1 flex cursor-pointer items-center gap-2 text-[13px] text-fg-muted">
                                <input
                                    type="checkbox"
                                    checked={copyHeader}
                                    onChange={(e) => {
                                        setCopyHeader(e.target.checked);
                                        store(HEADER_KEY, e.target.checked ? '1' : '0');
                                    }}
                                    className="h-3.5 w-3.5 accent-[var(--fg)]"
                                />
                                Include header row
                            </label>
                            <button type="button" onClick={copyTable} className="btn btn-primary btn-sm" aria-live="polite">
                                {copied ? <Check /> : <Copy />} {copied ? 'Copied, paste in Excel' : 'Copy table'}
                            </button>
                            <button type="button" onClick={() => downloadExcel(result.rows)} className="btn btn-secondary btn-sm">
                                <Download /> Excel
                            </button>
                            <button type="button" onClick={() => downloadCsv(result.rows)} className="btn btn-secondary btn-sm">
                                <Download /> CSV
                            </button>
                        </div>
                    </div>

                    {/* Things worth a second look; they don't stop the copy or download */}
                    {(result.unusedRecycled.length > 0 || result.withoutPo.length > 0 || result.linesWithoutInvoice > 0) && (
                        <div className="note note-warning mt-4">
                            <AlertTriangle />
                            <ul className="space-y-1 text-[13px]">
                                {result.unusedRecycled.length > 0 && (
                                    <li>
                                        {result.unusedRecycled.length} recycled PO{result.unusedRecycled.length > 1 ? 's are' : ' is'} not in the PO lines:{' '}
                                        <span className="font-mono text-[12px]">
                                            {result.unusedRecycled.slice(0, 8).join(', ')}
                                            {result.unusedRecycled.length > 8 && ` and ${result.unusedRecycled.length - 8} more`}
                                        </span>
                                    </li>
                                )}
                                {result.withoutPo.length > 0 && (
                                    <li>
                                        {result.withoutPo.length} invoice{result.withoutPo.length > 1 ? 's have' : ' has'} no PO number, so {result.withoutPo.length > 1 ? 'they are' : 'it is'} marked Normal:{' '}
                                        <span className="font-mono text-[12px]">{result.withoutPo.slice(0, 8).join(', ')}</span>
                                    </li>
                                )}
                                {result.linesWithoutInvoice > 0 && (
                                    <li>
                                        {result.linesWithoutInvoice} line{result.linesWithoutInvoice > 1 ? 's have' : ' has'} no invoice number and {result.linesWithoutInvoice > 1 ? 'were' : 'was'} left out.
                                    </li>
                                )}
                            </ul>
                        </div>
                    )}

                    <div className="segmented mt-5" role="group" aria-label="Show invoices by type">
                        {['All', 'Normal', 'Recycled', 'Mixed'].map((t) => (
                            <button key={t} type="button" onClick={() => setTypeFilter(t)} aria-pressed={typeFilter === t}>
                                {t}{' '}
                                <span className="tabular text-fg-subtle">
                                    {t === 'All' ? result.rows.length : result.counts[t]}
                                </span>
                            </button>
                        ))}
                    </div>

                    <div className="card mt-3 overflow-hidden">
                        <div className="max-h-[560px] overflow-auto">
                            <table className="w-full text-[13px]">
                                <thead className="sticky top-0 z-10">
                                    <tr className="border-b border-border bg-bg-subtle text-left text-[12px] text-fg-subtle">
                                        <th className="px-4 py-2 font-medium">Invoice number</th>
                                        <th className="px-4 py-2 font-medium">PO numbers</th>
                                        <th className="px-4 py-2 font-medium">Description</th>
                                        <th className="px-4 py-2 font-medium">Goods</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {shown.map((row) => {
                                        const label = row.Type;
                                        return (
                                            <tr key={row['Invoice Number']} className="align-top">
                                                <td className="whitespace-nowrap px-4 py-2.5 font-mono text-fg">{row['Invoice Number']}</td>
                                                <td className="px-4 py-2.5 font-mono text-[12px] text-fg-muted [overflow-wrap:anywhere]">
                                                    {row['PO Numbers'] || <span className="text-fg-subtle">—</span>}
                                                </td>
                                                <td className="px-4 py-2.5">
                                                    <span className={`badge ${TYPE_BADGE[label]}`} title={row.Description}>{label}</span>
                                                </td>
                                                <td className="px-4 py-2.5 text-fg-muted">{row.Goods || <span className="text-fg-subtle">—</span>}</td>
                                            </tr>
                                        );
                                    })}
                                    {shown.length === 0 && (
                                        <tr>
                                            <td colSpan={4} className="px-4 py-8 text-center text-fg-muted">No {typeFilter.toLowerCase()} invoices.</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>
            )}

            {/* How each invoice is described: the wording can be changed */}
            <section className="mt-10" aria-labelledby="porcelain-heading">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <h2 id="porcelain-heading" className="text-[13px] font-medium text-fg">Porcelain lines</h2>
                    {!editingTexts && (
                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingTexts(true)}>
                            <Pencil aria-hidden="true" /> Edit texts
                        </button>
                    )}
                </div>

                {editingTexts ? (
                    <>
                        <p className="mb-3 text-[12px] text-fg-muted">
                            {porcelain.scope === 'team'
                                ? 'Saved for your whole team, and used in the results below and in FCR Draft’s {{porcelain}} line.'
                                : isAuthenticated
                                    ? 'Your plan doesn’t share custom lines with a team, so these are kept in this browser.'
                                    : 'Kept in this browser. Log in to share them with your team.'}
                            {' '}Leave a box empty to use the {porcelain.siteTexts.normal ? 'site default' : 'default'}.
                        </p>
                        <PorcelainTextsEditor
                            initial={porcelain.custom}
                            fallbacks={porcelain.siteTexts}
                            fallbackName="site default"
                            saveLabel={porcelain.scope === 'team' ? 'Save for team' : 'Save'}
                            onSave={async (values) => {
                                await porcelain.save(values);
                                setEditingTexts(false);
                            }}
                            onCancel={() => setEditingTexts(false)}
                        />
                    </>
                ) : (
                    <dl className="grid gap-2 text-[13px] sm:grid-cols-3">
                        {PORCELAIN_KINDS.map((kind) => (
                            <div key={kind} className="rounded-lg border border-border px-3 py-2.5">
                                <dt className="flex items-center gap-2">
                                    <span className={`badge ${KIND_BADGE[kind]}`}>{KIND_LABELS[kind]}</span>
                                    <span className="text-fg-muted">{KIND_RULES[kind]}</span>
                                    {porcelain.custom[kind] && <span className="ml-auto text-[11px] text-fg-subtle">Edited</span>}
                                </dt>
                                <dd className="mt-1.5 font-mono text-[11px] leading-5 text-fg-subtle">{porcelain.texts[kind]}</dd>
                            </div>
                        ))}
                    </dl>
                )}
            </section>
        </div>
    );
};

export default PoProcessorPage;
