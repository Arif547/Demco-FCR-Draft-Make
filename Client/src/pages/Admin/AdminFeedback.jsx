// src/pages/Admin/AdminFeedback.jsx - what people sent through the Feedback button
import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, ChevronLeft, ChevronRight, Inbox, Loader, Trash2 } from 'lucide-react';
import { adminApi } from '../../utils/api';
import { timeAgo } from './adminFormat';

const FILTERS = [['new', 'New'], ['read', 'Read'], ['done', 'Done'], ['all', 'All']];
const KIND_BADGE = { problem: 'badge-red', idea: 'badge-green', question: 'badge-amber', other: '' };

const AdminFeedback = ({ onChanged }) => {
    const [status, setStatus] = useState('new');
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            setData(await adminApi.getFeedback({ status, page, limit: 20 }));
        } catch (err) {
            setError(err.message);
        }
    }, [status, page]);

    useEffect(() => {
        load();
    }, [load]);

    const mark = async (item, next) => {
        try {
            await adminApi.setFeedbackStatus(item.id, next);
            await load();
            onChanged?.();
        } catch (err) {
            setError(err.message);
        }
    };

    const remove = async (item) => {
        if (!window.confirm('Delete this message? This can’t be undone.')) return;
        try {
            await adminApi.deleteFeedback(item.id);
            await load();
            onChanged?.();
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div className="animate-in space-y-4">
            <div className="segmented" role="group" aria-label="Show">
                {FILTERS.map(([id, label]) => (
                    <button key={id} type="button" aria-pressed={status === id} onClick={() => { setStatus(id); setPage(1); }}>
                        {label}
                        {data && id !== 'all' && <span className="tabular ml-1.5 text-fg-subtle">{data.counts[id]}</span>}
                    </button>
                ))}
            </div>

            {error && <div className="note note-error" role="alert"><AlertCircle /><span>{error}</span></div>}

            {!data ? (
                <div className="flex items-center justify-center gap-2 p-10 text-sm text-fg-muted"><Loader className="h-4 w-4 animate-spin" /> Loading…</div>
            ) : data.items.length === 0 ? (
                <div className="card flex flex-col items-center gap-2 p-10 text-sm text-fg-muted">
                    <Inbox className="h-5 w-5" aria-hidden="true" /> {status === 'new' ? 'Nothing new.' : 'No messages here.'}
                </div>
            ) : (
                <ul className="space-y-3">
                    {data.items.map((f) => (
                        <li key={f.id} className="card p-4">
                            <div className="flex flex-wrap items-center gap-2 text-[12px]">
                                <span className={`badge ${KIND_BADGE[f.kind]}`}>{f.kind}</span>
                                {f.status === 'new' && <span className="badge badge-amber">New</span>}
                                <span className="text-fg-subtle">{timeAgo(f.createdAt)}</span>
                                {f.page && <span className="font-mono text-fg-subtle">{f.page}</span>}
                            </div>
                            <p className="mt-2 whitespace-pre-line text-[14px] text-fg [overflow-wrap:anywhere]">{f.message}</p>
                            <p className="mt-2 text-[12px] text-fg-muted">
                                {f.user
                                    ? <>{f.user.name} · <a href={`mailto:${f.user.email}`} className="underline underline-offset-2">{f.user.email}</a>{f.user.plan && <span className="text-fg-subtle"> · {f.user.plan}</span>}</>
                                    : f.contact ? <>Not signed in · {f.contact}</> : <span className="text-fg-subtle">Not signed in, no contact left</span>}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                {f.status !== 'read' && f.status !== 'done' && (
                                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => mark(f, 'read')}>Mark read</button>
                                )}
                                {f.status !== 'done' && (
                                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => mark(f, 'done')}><Check /> Done</button>
                                )}
                                {f.status !== 'new' && (
                                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => mark(f, 'new')}>Mark new</button>
                                )}
                                <button type="button" className="btn btn-danger-ghost btn-sm ml-auto" onClick={() => remove(f)}><Trash2 /> Delete</button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {data && data.pages > 1 && (
                <div className="flex items-center justify-end gap-2 text-[13px] text-fg-muted">
                    <span className="tabular">Page {data.page} of {data.pages}</span>
                    <button type="button" onClick={() => setPage((n) => n - 1)} disabled={page <= 1} className="btn btn-secondary btn-sm btn-icon" aria-label="Previous page"><ChevronLeft /></button>
                    <button type="button" onClick={() => setPage((n) => n + 1)} disabled={page >= data.pages} className="btn btn-secondary btn-sm btn-icon" aria-label="Next page"><ChevronRight /></button>
                </div>
            )}
        </div>
    );
};

export default AdminFeedback;
