// src/components/projects/InvoiceSearch.jsx - find a box by invoice, PO, LC or EXP number across all projects
import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Search, X, Check, Pencil, ArrowUpRight, AlertCircle } from 'lucide-react';
import { projectsApi } from '../../utils/api';

const MIN_LENGTH = 2;

/** Wrap the matching part of `text` in <mark> */
const Highlight = ({ text, query }) => {
    const value = String(text ?? '');
    const at = value.toLowerCase().indexOf(query.toLowerCase());
    if (!query || at === -1) return value;
    return (
        <>
            {value.slice(0, at)}
            <mark className="rounded-[3px] bg-warning-soft px-0.5 text-fg ring-1 ring-warning/30">
                {value.slice(at, at + query.length)}
            </mark>
            {value.slice(at + query.length)}
        </>
    );
};

/**
 * @param {{ value: string, onChange: (q: string) => void }} props
 *   value lives in the page URL (?q=) so a search survives reload and Back
 */
const InvoiceSearch = ({ value, onChange }) => {
    const [text, setText] = useState(value);
    const [state, setState] = useState({ status: 'idle', data: null, error: null });
    const inputRef = useRef(null);
    const query = value.trim();

    // Keep the box in step when the URL changes (Back / Forward)
    useEffect(() => setText(value), [value]);

    // Type, wait a moment, then put it in the URL
    useEffect(() => {
        if (text === value) return undefined;
        const t = setTimeout(() => onChange(text), 300);
        return () => clearTimeout(t);
    }, [text, value, onChange]);

    // Search when the query in the URL changes
    useEffect(() => {
        if (query.length < MIN_LENGTH) {
            setState({ status: 'idle', data: null, error: null });
            return undefined;
        }
        let cancelled = false;
        setState((s) => ({ ...s, status: 'loading', error: null }));
        projectsApi
            .search(query)
            .then((data) => !cancelled && setState({ status: 'done', data, error: null }))
            .catch((err) => !cancelled && setState({ status: 'error', data: null, error: err.message }));
        return () => {
            cancelled = true;
        };
    }, [query]);

    // "/" jumps to the search box
    useEffect(() => {
        const onKey = (e) => {
            if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
            const tag = document.activeElement?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || document.activeElement?.isContentEditable) return;
            e.preventDefault();
            inputRef.current?.focus();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const clear = () => {
        setText('');
        onChange('');
        inputRef.current?.focus();
    };

    const results = state.data?.results || [];

    return (
        <section aria-label="Find an invoice">
            <div className="relative max-w-xl">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
                <label htmlFor="invoice-search" className="sr-only">Find an invoice, PO, LC or EXP number in all projects</label>
                <input
                    id="invoice-search"
                    ref={inputRef}
                    type="search"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Escape' && text) {
                            e.preventDefault();
                            clear();
                        } else if (e.key === 'Enter') {
                            onChange(text);
                        }
                    }}
                    placeholder="Find an invoice, PO, LC or EXP number in all projects"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={60}
                    className="input w-full pl-9 pr-16 [&::-webkit-search-cancel-button]:appearance-none"
                />
                <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1">
                    {state.status === 'loading' && <span className="spinner" aria-hidden="true" />}
                    {text ? (
                        <button type="button" onClick={clear} className="btn btn-ghost btn-icon btn-sm" aria-label="Clear search">
                            <X />
                        </button>
                    ) : (
                        <kbd className="kbd" aria-hidden="true">/</kbd>
                    )}
                </div>
            </div>

            {query.length > 0 && query.length < MIN_LENGTH && (
                <p className="mt-2 text-[13px] text-fg-subtle">Type at least {MIN_LENGTH} characters.</p>
            )}

            {state.status === 'error' && (
                <div className="note note-error mt-4 max-w-xl" role="alert">
                    <AlertCircle />
                    <p>{state.error}</p>
                </div>
            )}

            {state.data && (
                <div className="mt-4" aria-live="polite">
                    <p className="mb-2 text-[13px] text-fg-muted">
                        {state.data.total === 0
                            ? <>No box matches “{state.data.query}”.</>
                            : <>
                                {state.data.total} {state.data.total === 1 ? 'box matches' : 'boxes match'} “{state.data.query}”
                                {state.data.more && <> · showing the first {results.length}</>}
                            </>}
                    </p>

                    {results.length > 0 && (
                        <ul className="card divide-y divide-border overflow-hidden">
                            {results.map((r) => {
                                // Show where it matched, unless that was the invoice number already in the title
                                const extra = r.matchedIn.filter((m) => m.field !== 'invoiceNo');
                                return (
                                    <li key={`${r.projectId}-${r.boxId}`}>
                                        <Link
                                            to={`/project/${r.projectId}?box=${encodeURIComponent(r.boxId)}`}
                                            className="group flex items-start gap-4 px-4 py-3 transition-colors hover:bg-bg-subtle focus-visible:bg-bg-subtle"
                                        >
                                            <span className="tabular mt-0.5 w-8 shrink-0 font-mono text-xs text-fg-subtle">
                                                #{r.index}
                                            </span>
                                            <span className="min-w-0 flex-1">
                                                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                    <span className="font-mono text-[13px] font-medium text-fg">
                                                        <Highlight text={r.invoiceNo || '—'} query={query} />
                                                    </span>
                                                    {r.invoiceDate && (
                                                        <span className="font-mono text-xs text-fg-subtle">{r.invoiceDate}</span>
                                                    )}
                                                    {r.copied ? (
                                                        <span className="badge badge-green"><Check /> Copied</span>
                                                    ) : (
                                                        <span className="badge">Not copied</span>
                                                    )}
                                                    {r.edited && <span className="badge badge-amber"><Pencil /> Edited</span>}
                                                </span>
                                                <span className="mt-0.5 block truncate text-xs text-fg-muted">
                                                    {r.projectName} · {r.year}
                                                </span>
                                                {extra.length > 0 && (
                                                    <span className="mt-1 block space-y-0.5">
                                                        {extra.map((m) => (
                                                            <span key={m.field} className="block truncate text-xs text-fg-subtle">
                                                                <span className="label-mono mr-1.5">{m.label}</span>
                                                                <Highlight text={m.value} query={query} />
                                                            </span>
                                                        ))}
                                                    </span>
                                                )}
                                            </span>
                                            <ArrowUpRight
                                                className="mt-0.5 h-4 w-4 shrink-0 text-fg-subtle transition-colors group-hover:text-fg"
                                                aria-hidden="true"
                                            />
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}
        </section>
    );
};

export default InvoiceSearch;
