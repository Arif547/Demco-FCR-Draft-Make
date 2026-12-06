// src/components/fcr/InvoiceReuseNote.jsx - invoices in the uploaded sheet that are already in a saved project
import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpRight } from 'lucide-react';

const VISIBLE_PROJECTS = 3;
const VISIBLE_INVOICES = 12;

/**
 * @param {{ matches: Array<{ invoiceNo: string, projectId: string, projectName: string, year: number,
 *   boxId: string, index: number, copied: boolean }> }} props
 */
const InvoiceReuseNote = ({ matches }) => {
    const [showAll, setShowAll] = useState(false);

    // One group per project, newest first (the server already sorts that way)
    const { groups, invoiceCount } = useMemo(() => {
        const byProject = new Map();
        matches.forEach((m) => {
            if (!byProject.has(m.projectId)) {
                byProject.set(m.projectId, { projectId: m.projectId, name: m.projectName, year: m.year, boxes: [] });
            }
            byProject.get(m.projectId).boxes.push(m);
        });
        return {
            groups: [...byProject.values()],
            invoiceCount: new Set(matches.map((m) => m.invoiceNo.toUpperCase())).size,
        };
    }, [matches]);

    if (groups.length === 0) return null;

    const visibleGroups = showAll ? groups : groups.slice(0, VISIBLE_PROJECTS);
    const canExpand = groups.length > VISIBLE_PROJECTS || groups.some((g) => g.boxes.length > VISIBLE_INVOICES);

    return (
        <div className="note note-warning mt-4" role="status">
            <AlertTriangle aria-hidden="true" />
            <div className="min-w-0 flex-1">
                <p className="font-medium">
                    <span className="tabular">{invoiceCount}</span> {invoiceCount === 1 ? 'invoice is' : 'invoices are'} already in{' '}
                    {groups.length === 1 ? 'another project' : <><span className="tabular">{groups.length}</span> other projects</>}
                </p>
                <p className="mt-0.5 text-[13px] opacity-90">
                    Check you aren’t filing the same invoice twice. Links open the saved box in a new tab.
                </p>

                <ul className="mt-3 space-y-3">
                    {visibleGroups.map((g) => {
                        const copied = g.boxes.filter((b) => b.copied).length;
                        const boxes = showAll ? g.boxes : g.boxes.slice(0, VISIBLE_INVOICES);
                        return (
                            <li key={g.projectId}>
                                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]">
                                    <a
                                        href={`/project/${g.projectId}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="inline-flex items-center gap-0.5 font-medium text-fg underline-offset-4 hover:underline"
                                    >
                                        {g.name}
                                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    </a>
                                    <span className="font-mono text-xs text-fg-subtle">{g.year}</span>
                                    <span className={`badge ${copied === g.boxes.length ? 'badge-green' : ''}`}>
                                        <span className="tabular">{copied}/{g.boxes.length}</span>&nbsp;copied
                                    </span>
                                </p>
                                <p className="mt-1 flex flex-wrap gap-x-2 gap-y-1">
                                    {boxes.map((b) => (
                                        <a
                                            key={b.boxId}
                                            href={`/project/${b.projectId}?box=${encodeURIComponent(b.boxId)}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            title={`Box #${b.index}${b.copied ? ' · copied' : ' · not copied yet'}`}
                                            className="font-mono text-[12px] text-fg underline decoration-dotted underline-offset-4 hover:decoration-solid"
                                        >
                                            {b.invoiceNo}
                                        </a>
                                    ))}
                                </p>
                            </li>
                        );
                    })}
                </ul>

                {canExpand && (
                    <button
                        type="button"
                        onClick={() => setShowAll((v) => !v)}
                        className="mt-3 text-[13px] font-medium text-fg underline-offset-4 hover:underline"
                    >
                        {showAll ? 'Show fewer' : 'Show all'}
                    </button>
                )}
            </div>
        </div>
    );
};

export default InvoiceReuseNote;
