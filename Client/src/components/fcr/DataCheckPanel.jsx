// src/components/fcr/DataCheckPanel.jsx - results of the pre-processing data check
import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle, Eraser } from 'lucide-react';

const VISIBLE = 6;

/**
 * @param {{
 *   result: ReturnType<typeof import('../../utils/dataChecks').checkRows>,
 *   rowCount: number,
 *   formatName: string,
 *   onRemoveEmptyRows: () => void,
 * }} props
 */
const DataCheckPanel = ({ result, rowCount, formatName, onRemoveEmptyRows }) => {
    const [showAll, setShowAll] = useState(false);
    const [filter, setFilter] = useState('all'); // all | error | warning
    const { issues, errorCount, warningCount, rowsWithIssues, emptyRows } = result;

    if (issues.length === 0) {
        return (
            <div className="note note-success mt-4" role="status">
                <CheckCircle aria-hidden="true" />
                <span>
                    Data check passed: all <span className="tabular">{rowCount}</span> rows have what the “{formatName}” format needs.
                </span>
            </div>
        );
    }

    const filtered = filter === 'all' ? issues : issues.filter((x) => x.severity === filter);
    const visible = showAll ? filtered : filtered.slice(0, VISIBLE);
    const parts = [
        errorCount && `${errorCount} ${errorCount === 1 ? 'problem' : 'problems'}`,
        warningCount && `${warningCount} to check`,
    ].filter(Boolean);

    return (
        <section className="mt-4 overflow-hidden rounded-lg border border-border" aria-labelledby="data-check-title">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-bg-subtle px-4 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                    {errorCount ? (
                        <AlertCircle className="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
                    ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                    )}
                    <h3 id="data-check-title" className="text-[13px] font-medium text-fg">
                        Data check: {parts.join(', ')}
                        {rowsWithIssues > 0 && (
                            <span className="font-normal text-fg-muted">
                                {' '}in <span className="tabular">{rowsWithIssues}</span> of <span className="tabular">{rowCount}</span> boxes
                            </span>
                        )}
                    </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {emptyRows.length > 0 && (
                        <button type="button" onClick={onRemoveEmptyRows} className="btn btn-secondary btn-sm">
                            <Eraser /> Remove {emptyRows.length} empty {emptyRows.length === 1 ? 'row' : 'rows'}
                        </button>
                    )}
                    {errorCount > 0 && warningCount > 0 && (
                        <div className="segmented" role="group" aria-label="Show">
                            {[
                                ['all', 'All'],
                                ['error', 'Problems'],
                                ['warning', 'To check'],
                            ].map(([id, label]) => (
                                <button
                                    key={id}
                                    type="button"
                                    aria-pressed={filter === id}
                                    onClick={() => setFilter(id)}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            <ul className="divide-y divide-border">
                {visible.map((issue, i) => (
                    <li key={`${issue.row}-${issue.column}-${i}`} className="flex gap-3 px-4 py-2.5 text-[13px]">
                        <span
                            className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${issue.severity === 'error' ? 'bg-danger' : 'bg-warning'}`}
                            aria-label={issue.severity === 'error' ? 'Problem' : 'To check'}
                        />
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="font-medium text-fg">
                                    {issue.row ? `Box ${issue.row}` : 'Whole file'}
                                </span>
                                {issue.invoice && (
                                    <span className="tabular font-mono text-[12px] text-fg-subtle">Invoice {issue.invoice}</span>
                                )}
                                {issue.column && (
                                    <span className="badge badge-outline font-mono text-[11px] font-normal">{issue.column}</span>
                                )}
                                {issue.value && (
                                    <span className="max-w-[14rem] truncate font-mono text-[12px] text-fg-muted" title={issue.value}>
                                        “{issue.value}”
                                    </span>
                                )}
                            </div>
                            <p className="mt-0.5 text-fg-muted">{issue.message}</p>
                        </div>
                    </li>
                ))}
            </ul>

            {filtered.length > VISIBLE && (
                <div className="border-t border-border px-4 py-2">
                    <button type="button" onClick={() => setShowAll((v) => !v)} className="btn btn-ghost btn-sm">
                        {showAll ? 'Show fewer' : `Show all ${filtered.length}`}
                    </button>
                </div>
            )}

            <p className="border-t border-border bg-bg-subtle px-4 py-2 text-[12px] text-fg-subtle">
                You can still process the data. Fix the file and upload it again to clear these.
            </p>
        </section>
    );
};

export default DataCheckPanel;
