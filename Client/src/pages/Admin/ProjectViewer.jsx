// src/pages/Admin/ProjectViewer.jsx - an admin looks at a user's project, read-only (every look is written to the activity log)
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Eye, Loader, Search, X } from 'lucide-react';
import { adminApi } from '../../utils/api';
import { fmtDateTime, timeAgo } from './adminFormat';

const ProjectViewer = ({ projectId, onClose }) => {
    const [project, setProject] = useState(null);
    const [error, setError] = useState(null);
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState('all');
    const closeRef = useRef(null);

    useEffect(() => {
        let active = true;
        adminApi.getProjectReadOnly(projectId)
            .then((d) => active && setProject(d.project))
            .catch((err) => active && setError(err.message));
        return () => { active = false; };
    }, [projectId]);

    useEffect(() => {
        const previous = document.activeElement;
        requestAnimationFrame(() => closeRef.current?.focus());
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                onClose();
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            if (previous instanceof HTMLElement) previous.focus?.();
        };
    }, [onClose]);

    const shown = useMemo(() => {
        if (!project) return [];
        const q = query.trim().toLowerCase();
        return project.boxes.filter((b) => {
            if (filter === 'copied' && !b.copied) return false;
            if (filter === 'open' && b.copied) return false;
            return !q || [b.invoiceNo, b.poNumbers, b.goods, b.text].some((v) => String(v || '').toLowerCase().includes(q));
        });
    }, [project, query, filter]);

    const copiedCount = project ? project.boxes.filter((b) => b.copied).length : 0;

    return (
        <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 py-8" role="presentation">
            <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
            <div role="dialog" aria-modal="true" aria-labelledby="viewer-title" className="animate-in relative flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
                <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-3.5">
                    <div className="min-w-0">
                        <h2 id="viewer-title" className="truncate text-[15px] font-semibold tracking-[-0.01em]">
                            {project ? `${project.name} · ${project.year}` : 'Project'}
                        </h2>
                        {project && (
                            <p className="text-[12px] text-fg-subtle">
                                {project.owner ? `${project.owner.name} (${project.owner.email})` : 'No owner'} · changed {timeAgo(project.updatedAt)}
                                {project.template ? ` · format: ${project.template}` : ''}
                            </p>
                        )}
                    </div>
                    <button ref={closeRef} type="button" onClick={onClose} className="btn btn-ghost btn-icon btn-sm" aria-label="Close"><X /></button>
                </div>

                <div className="note mx-5 mt-4 text-[13px]">
                    <Eye aria-hidden="true" />
                    <span>Read-only. You can look but not change anything. Opening a project is recorded in the activity log.</span>
                </div>

                {error ? (
                    <div className="note note-error m-5" role="alert"><AlertCircle aria-hidden="true" /><span>{error}</span></div>
                ) : !project ? (
                    <div className="flex items-center justify-center gap-2 p-10 text-sm text-fg-muted"><Loader className="h-4 w-4 animate-spin" /> Loading…</div>
                ) : (
                    <>
                        <div className="flex flex-wrap items-center gap-3 px-5 py-3">
                            <div className="relative w-full sm:max-w-xs">
                                <label htmlFor="viewer-search" className="sr-only">Search boxes</label>
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
                                <input id="viewer-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Invoice, PO, goods…" className="input pl-9" />
                            </div>
                            <div className="segmented" role="group" aria-label="Show">
                                <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All {project.boxes.length}</button>
                                <button type="button" aria-pressed={filter === 'copied'} onClick={() => setFilter('copied')}>Copied {copiedCount}</button>
                                <button type="button" aria-pressed={filter === 'open'} onClick={() => setFilter('open')}>Not copied {project.boxes.length - copiedCount}</button>
                            </div>
                        </div>
                        <ul className="divide-y divide-border overflow-y-auto border-t border-border">
                            {shown.map((b) => (
                                <li key={b.id || b.index} className="px-5 py-3">
                                    <div className="flex flex-wrap items-center gap-2 text-[13px]">
                                        <span className="tabular font-medium text-fg">#{b.index}</span>
                                        <span className="font-mono text-fg-muted">Invoice {b.invoiceNo || '—'}</span>
                                        {b.copied
                                            ? <span className="badge badge-green"><Check aria-hidden="true" /> Copied{b.copiedBy ? ` by ${b.copiedBy}` : ''}{b.copiedAt ? ` · ${fmtDateTime(b.copiedAt)}` : ''}</span>
                                            : <span className="badge badge-outline">Not copied</span>}
                                        {b.edited && <span className="badge badge-amber">Edited</span>}
                                    </div>
                                    <p className="mt-1 text-[12px] text-fg-subtle [overflow-wrap:anywhere]">{b.poNumbers}{b.goods ? ` · ${b.goods}` : ''}</p>
                                    {b.note && <p className="mt-1 text-[12px] text-warning">Note: {b.note}</p>}
                                    <pre className="mt-2 whitespace-pre-wrap rounded-md border border-border bg-bg-subtle p-3 font-mono text-[11px] leading-5 text-fg-muted">{b.text}</pre>
                                </li>
                            ))}
                            {shown.length === 0 && <li className="px-5 py-8 text-center text-sm text-fg-muted">No boxes match.</li>}
                        </ul>
                    </>
                )}
            </div>
        </div>
    );
};

export default ProjectViewer;
