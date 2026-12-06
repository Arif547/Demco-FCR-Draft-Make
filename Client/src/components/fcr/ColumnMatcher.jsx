// src/components/fcr/ColumnMatcher.jsx - "Match your columns" when the sheet's headers differ
import React, { useMemo, useState } from 'react';
import { ArrowRight, Check, Columns3, X } from 'lucide-react';
import { REQUIRED_COLUMNS } from '../../utils/formatters';
import { EMPTY_COLUMN } from '../../utils/columnMatching';

const firstValue = (rows, column) => {
    if (!column || column === EMPTY_COLUMN) return '';
    const row = rows.find((r) => String(r[column] ?? '').trim());
    return row ? String(row[column]).trim() : '';
};

/**
 * @param {{
 *   fileName: string, headers: string[], rows: object[],
 *   initialMapping: Record<string, string|null>, how: Record<string, string|null>,
 *   onConfirm: (mapping: Record<string, string>, remember: boolean) => void, onCancel: () => void,
 * }} props
 */
const ColumnMatcher = ({ fileName, headers, rows, initialMapping, how, onConfirm, onCancel }) => {
    const [mapping, setMapping] = useState(initialMapping);
    const [remember, setRemember] = useState(true);
    const [showAll, setShowAll] = useState(false);

    // Columns that need a look: suggested or not found. The rest matched by name.
    const review = REQUIRED_COLUMNS.filter((c) => how[c] === 'suggested' || how[c] === null);
    const autoCount = REQUIRED_COLUMNS.length - review.length;
    const shown = showAll ? REQUIRED_COLUMNS : review;

    const missing = REQUIRED_COLUMNS.filter((c) => !mapping[c]);
    const usedBy = useMemo(() => {
        const m = new Map();
        Object.entries(mapping).forEach(([target, source]) => {
            if (source && source !== EMPTY_COLUMN) m.set(source, [...(m.get(source) || []), target]);
        });
        return m;
    }, [mapping]);

    return (
        <section className="animate-in overflow-hidden rounded-lg border border-border-strong" aria-labelledby="column-matcher-title">
            <div className="flex items-start justify-between gap-4 border-b border-border bg-bg-subtle px-4 py-3">
                <div className="flex min-w-0 gap-3">
                    <Columns3 className="mt-0.5 h-4 w-4 shrink-0 text-fg" aria-hidden="true" />
                    <div className="min-w-0">
                        <h3 id="column-matcher-title" className="text-sm font-medium text-fg">Match your columns</h3>
                        <p className="mt-0.5 text-[13px] text-fg-muted">
                            <span className="font-mono text-fg">{fileName}</span> names some columns differently. Check the
                            matches below{autoCount > 0 && <> ({autoCount} matched by name)</>}.
                        </p>
                    </div>
                </div>
                <button type="button" onClick={onCancel} className="btn btn-ghost btn-icon btn-sm" aria-label="Cancel upload">
                    <X />
                </button>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                    <thead>
                        <tr className="border-b border-border text-left text-[12px] text-fg-subtle">
                            <th className="px-4 py-2 font-medium">FCR needs</th>
                            <th className="w-6" aria-hidden="true" />
                            <th className="px-4 py-2 font-medium">Column in your file</th>
                            <th className="hidden px-4 py-2 font-medium sm:table-cell">First value</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                        {shown.map((target) => {
                            const source = mapping[target];
                            const clash = source && source !== EMPTY_COLUMN && (usedBy.get(source) || []).length > 1;
                            const sample = firstValue(rows, source);
                            return (
                                <tr key={target}>
                                    <td className="px-4 py-2 align-middle">
                                        <span className="font-mono text-[12px] text-fg">{target}</span>
                                        {how[target] === 'suggested' && source === initialMapping[target] && (
                                            <span className="badge badge-outline ml-2 text-[10px] font-normal">suggested</span>
                                        )}
                                    </td>
                                    <td className="text-fg-subtle" aria-hidden="true">
                                        <ArrowRight className="h-3.5 w-3.5 rotate-180" />
                                    </td>
                                    <td className="px-4 py-2">
                                        <label htmlFor={`match-${target}`} className="sr-only">Column for {target}</label>
                                        <select
                                            id={`match-${target}`}
                                            value={source ?? ''}
                                            onChange={(e) => setMapping((m) => ({ ...m, [target]: e.target.value || null }))}
                                            className={`input h-8 min-w-[12rem] py-0 text-[13px] ${!source ? 'border-warning' : ''}`}
                                        >
                                            <option value="">Choose a column…</option>
                                            {headers.map((h) => (
                                                <option key={h} value={h}>{h}</option>
                                            ))}
                                            <option value={EMPTY_COLUMN}>Not in my file (leave empty)</option>
                                        </select>
                                        {clash && (
                                            <p className="mt-1 text-[12px] text-warning">Also used for {usedBy.get(source).filter((t) => t !== target).join(', ')}</p>
                                        )}
                                    </td>
                                    <td className="hidden max-w-[14rem] truncate px-4 py-2 font-mono text-[12px] text-fg-muted sm:table-cell" title={sample}>
                                        {source === EMPTY_COLUMN ? <span className="text-fg-subtle">empty</span> : sample || <span className="text-fg-subtle">—</span>}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3">
                <div className="flex flex-wrap items-center gap-4">
                    {autoCount > 0 && (
                        <button type="button" onClick={() => setShowAll((v) => !v)} className="text-[13px] text-fg-muted underline-offset-4 hover:text-fg hover:underline">
                            {showAll ? 'Show only the ones to check' : `Show all ${REQUIRED_COLUMNS.length} columns`}
                        </button>
                    )}
                    <label className="flex items-center gap-2 text-[13px] text-fg-muted">
                        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-3.5 w-3.5 accent-current" />
                        Remember for next time
                    </label>
                </div>
                <div className="flex items-center gap-2">
                    {missing.length > 0 && (
                        <span className="text-[12px] text-fg-subtle">{missing.length} left to choose</span>
                    )}
                    <button type="button" onClick={onCancel} className="btn btn-secondary btn-sm">Cancel</button>
                    <button
                        type="button"
                        onClick={() => onConfirm(mapping, remember)}
                        disabled={missing.length > 0}
                        className="btn btn-primary btn-sm"
                    >
                        <Check /> Use these columns
                    </button>
                </div>
            </div>
        </section>
    );
};

export default ColumnMatcher;
