// src/pages/Admin/AdminErrors.jsx - errors from the server and from people's browsers
import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, Loader, Monitor, Server, ShieldCheck, Trash2 } from 'lucide-react';
import { adminApi } from '../../utils/api';
import { timeAgo } from './adminFormat';

const AdminErrors = ({ onChanged }) => {
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [open, setOpen] = useState(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            setData(await adminApi.getErrors({ page, limit: 20 }));
        } catch (err) {
            setError(err.message);
        }
    }, [page]);

    useEffect(() => {
        load();
    }, [load]);

    const remove = async (id) => {
        try {
            await adminApi.deleteError(id);
            await load();
            onChanged?.();
        } catch (err) {
            setError(err.message);
        }
    };

    const clearAll = async () => {
        if (!window.confirm('Clear the whole error log?')) return;
        try {
            await adminApi.clearErrors();
            setPage(1);
            await load();
            onChanged?.();
        } catch (err) {
            setError(err.message);
        }
    };

    return (
        <div className="animate-in space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="copy max-w-xl">
                    Things that failed on the server or crashed in someone’s browser. The same error is shown once with a count.
                    Entries are kept for 30 days after they last happen.
                </p>
                {data?.total > 0 && (
                    <button type="button" onClick={clearAll} className="btn btn-secondary btn-sm"><Trash2 /> Clear all</button>
                )}
            </div>
            {error && <div className="note note-error" role="alert"><AlertCircle aria-hidden="true" /><span>{error}</span></div>}

            {!data ? (
                <div className="flex items-center justify-center gap-2 p-10 text-sm text-fg-muted"><Loader className="h-4 w-4 animate-spin" /> Loading…</div>
            ) : data.items.length === 0 ? (
                <div className="card flex flex-col items-center gap-2 p-10 text-sm text-fg-muted">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" /> No errors. Nice.
                </div>
            ) : (
                <ul className="space-y-3">
                    {data.items.map((e) => {
                        const Icon = e.source === 'server' ? Server : Monitor;
                        return (
                            <li key={e.id} className="card p-4">
                                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                                    <span className={`badge ${e.source === 'server' ? 'badge-red' : 'badge-amber'}`}><Icon aria-hidden="true" /> {e.source === 'server' ? 'Server' : 'Browser'}</span>
                                    {e.status && <span className="tabular text-fg-subtle">{e.status}</span>}
                                    <span className="tabular badge badge-outline">{e.count}×</span>
                                    <span className="text-fg-subtle">last {timeAgo(e.lastAt)}</span>
                                </div>
                                <p className="mt-2 text-[14px] font-medium text-fg [overflow-wrap:anywhere]">{e.message}</p>
                                {e.where && <p className="mt-0.5 font-mono text-[12px] text-fg-muted [overflow-wrap:anywhere]">{e.where}</p>}
                                {e.userEmail && <p className="mt-1 text-[12px] text-fg-subtle">Last seen by {e.userEmail}</p>}
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {e.stack && (
                                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(open === e.id ? null : e.id)} aria-expanded={open === e.id}>
                                            {open === e.id ? 'Hide details' : 'Details'}
                                        </button>
                                    )}
                                    <button type="button" className="btn btn-danger-ghost btn-sm ml-auto" onClick={() => remove(e.id)}><Trash2 /> Delete</button>
                                </div>
                                {open === e.id && (
                                    <pre className="mt-2 max-h-64 overflow-auto rounded-md border border-border bg-bg-subtle p-3 text-[11px] leading-5 text-fg-muted">{e.stack}{e.userAgent ? `\n\n${e.userAgent}` : ''}</pre>
                                )}
                            </li>
                        );
                    })}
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

export default AdminErrors;
