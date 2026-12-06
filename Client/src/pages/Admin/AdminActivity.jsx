// src/pages/Admin/AdminActivity.jsx - what admins changed: plans, payments, users, site switches
import React, { useCallback, useEffect, useState } from 'react';
import {
    AlertCircle, Ban, ChevronLeft, ChevronRight, Layers, Loader, Megaphone, Receipt, Settings2, UserCheck, UserCog, Wallet,
} from 'lucide-react';
import { adminApi } from '../../utils/api';
import { fmtDateTime } from './adminFormat';
import AdminErrors from './AdminErrors';

// The part of the action before the dot picks the icon
const ICONS = { plan: Layers, payment: Receipt, billing: Wallet, user: UserCog, site: Megaphone, projects: Settings2 };
const iconFor = (action) => {
    if (action === 'user.suspend') return Ban;
    if (action === 'user.activate') return UserCheck;
    return ICONS[action.split('.')[0]] || Settings2;
};

const AdminActivity = ({ errorCount = 0, onChanged }) => {
    const [view, setView] = useState('changes');
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            setData(await adminApi.getActivity({ page, limit: 30 }));
        } catch (err) {
            setError(err.message);
        }
    }, [page]);

    useEffect(() => {
        load();
    }, [load]);

    return (
        <div className="animate-in space-y-4">
            <div className="segmented" role="group" aria-label="Show">
                <button type="button" aria-pressed={view === 'changes'} onClick={() => setView('changes')}>Admin changes</button>
                <button type="button" aria-pressed={view === 'errors'} onClick={() => setView('errors')}>
                    Errors{errorCount > 0 && <span className="tabular ml-1.5 text-warning">{errorCount}</span>}
                </button>
            </div>
            {view === 'errors' ? <AdminErrors onChanged={onChanged} /> : (<>
            <p className="copy max-w-xl">A record of what admins changed, newest first. Entries are kept for 180 days.</p>
            {error && <div className="note note-error" role="alert"><AlertCircle aria-hidden="true" /><span>{error}</span></div>}

            <div className="card overflow-hidden">
                {!data ? (
                    <div className="flex items-center justify-center gap-2 p-10 text-sm text-fg-muted"><Loader className="h-4 w-4 animate-spin" /> Loading…</div>
                ) : data.entries.length === 0 ? (
                    <p className="p-10 text-center text-sm text-fg-muted">Nothing yet. Changes you make in the admin dashboard show up here.</p>
                ) : (
                    <ul className="divide-y divide-border">
                        {data.entries.map((e) => {
                            const Icon = iconFor(e.action);
                            return (
                                <li key={e.id} className="flex items-start gap-3 px-5 py-3">
                                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-fg-subtle" aria-hidden="true" />
                                    <div className="min-w-0 flex-1">
                                        <p className="text-sm text-fg">{e.summary}</p>
                                        <p className="mt-0.5 text-[12px] text-fg-subtle">{e.adminName || e.adminEmail || 'An admin'}</p>
                                    </div>
                                    <time dateTime={e.createdAt} className="tabular shrink-0 text-[12px] text-fg-muted">{fmtDateTime(e.createdAt)}</time>
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            {data && data.pages > 1 && (
                <div className="flex items-center justify-between gap-2 text-[13px] text-fg-muted">
                    <span className="tabular">{data.total} changes</span>
                    <div className="flex items-center gap-2">
                        <span className="tabular">Page {data.page} of {data.pages}</span>
                        <button type="button" onClick={() => setPage((n) => n - 1)} disabled={page <= 1} className="btn btn-secondary btn-sm btn-icon" aria-label="Newer"><ChevronLeft /></button>
                        <button type="button" onClick={() => setPage((n) => n + 1)} disabled={page >= data.pages} className="btn btn-secondary btn-sm btn-icon" aria-label="Older"><ChevronRight /></button>
                    </div>
                </div>
            )}
            </>)}
        </div>
    );
};

export default AdminActivity;
