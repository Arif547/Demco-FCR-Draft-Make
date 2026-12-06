// src/pages/Admin/AdminPayments.jsx - check reported payments (bKash, Nagad, bank…) and approve or reject them
import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, ChevronLeft, ChevronRight, Copy, Inbox, Loader, X } from 'lucide-react';
import { adminApi } from '../../utils/api';
import { formatBdt } from '../../hooks/useBillingConfig';
import { fmtDate, fmtDateTime, nextExpiry } from './adminFormat';
import MethodBadge from '../../components/billing/MethodBadge';

const FILTERS = [
    ['pending', 'To check'],
    ['approved', 'Approved'],
    ['rejected', 'Rejected'],
    ['all', 'All'],
];
const STATUS_BADGE = { pending: 'badge-amber', approved: 'badge-green', rejected: 'badge-red' };

const AdminPayments = ({ onChanged }) => {
    const [status, setStatus] = useState('pending');
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [busyId, setBusyId] = useState(null);
    const [rejecting, setRejecting] = useState(null); // { id, reason }
    const [message, setMessage] = useState(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            setData(await adminApi.getPayments({ status, page, limit: 20 }));
        } catch (err) {
            setError(err.message);
        }
    }, [status, page]);

    useEffect(() => {
        load();
    }, [load]);

    // Logos the admin uploaded, by method id (payments only keep the method's id and name)
    const [logos, setLogos] = useState({});
    useEffect(() => {
        let active = true;
        adminApi
            .getStats()
            .then(({ billing }) => {
                if (active) setLogos(Object.fromEntries((billing?.methods || []).filter((m) => m.logo).map((m) => [m.id, m.logo])));
            })
            .catch(() => {
                /* no logos: the default badges show */
            });
        return () => {
            active = false;
        };
    }, []);

    const approve = async (p) => {
        const until = fmtDate(nextExpiry(p.user, p.days || 365, p.plan));
        if (!window.confirm(
            `Approve ${formatBdt(p.amount)} by ${p.methodLabel} from ${p.user?.name || 'this user'} (ID ${p.trxId})?\n\n` +
            `Only approve after you’ve found this transaction in your ${p.methodLabel} account.\nThey get ${p.planName} until ${until}.`
        )) return;
        setBusyId(p.id);
        setMessage(null);
        try {
            const res = await adminApi.approvePayment(p.id);
            setMessage({ type: 'success', text: `Approved. ${res.user.name} is on ${res.user.planName} until ${fmtDate(res.user.planExpiresAt)}.` });
            await load();
            onChanged?.();
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setBusyId(null);
        }
    };

    const reject = async (e) => {
        e.preventDefault();
        const { id, reason } = rejecting;
        setBusyId(id);
        setMessage(null);
        try {
            await adminApi.rejectPayment(id, reason.trim() || null);
            setRejecting(null);
            setMessage({ type: 'success', text: 'Payment rejected. The user sees the reason on their Billing page.' });
            await load();
            onChanged?.();
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setBusyId(null);
        }
    };

    const changeFilter = (id) => {
        setStatus(id);
        setPage(1);
        setRejecting(null);
        setMessage(null);
    };

    return (
        <div className="animate-in space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="segmented" role="group" aria-label="Payment status">
                    {FILTERS.map(([id, label]) => (
                        <button key={id} type="button" aria-pressed={status === id} onClick={() => changeFilter(id)}>
                            {label}
                        </button>
                    ))}
                </div>
                {data && <p className="tabular text-[13px] text-fg-muted">{data.total} {data.total === 1 ? 'payment' : 'payments'}</p>}
            </div>

            {status === 'pending' && (
                <p className="text-[13px] text-fg-muted">
                    Open the account each payment was sent to, find the transaction ID and check the amount, then approve it. Approving puts the user on the plan they paid for.
                </p>
            )}

            {message && (
                <div className={`note ${message.type === 'success' ? 'note-success' : 'note-error'}`} role={message.type === 'success' ? 'status' : 'alert'}>
                    {message.type === 'success' ? <Check /> : <AlertCircle />}
                    <span>{message.text}</span>
                </div>
            )}
            {error && <div className="note note-error" role="alert"><AlertCircle /><span>{error}</span></div>}

            <div className="card overflow-hidden">
                {!data ? (
                    <div className="flex items-center justify-center gap-2 p-10 text-sm text-fg-muted"><Loader className="h-4 w-4 animate-spin" /> Loading…</div>
                ) : data.payments.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-fg-muted">
                        <Inbox className="h-5 w-5" aria-hidden="true" />
                        {status === 'pending' ? 'Nothing to check. You’re all caught up.' : 'No payments here yet.'}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-[13px]">
                            <thead>
                                <tr className="border-b border-border bg-bg-subtle text-left text-[12px] text-fg-subtle">
                                    <th className="px-4 py-2 font-medium">Sent</th>
                                    <th className="px-4 py-2 font-medium">User</th>
                                    <th className="px-4 py-2 font-medium">Paid by</th>
                                    <th className="px-4 py-2 font-medium">Plan</th>
                                    <th className="px-4 py-2 font-medium">Transaction ID</th>
                                    <th className="px-4 py-2 font-medium">Amount</th>
                                    <th className="px-4 py-2 text-right font-medium">{status === 'pending' ? 'Action' : 'Status'}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {data.payments.map((p) => (
                                    <React.Fragment key={p.id}>
                                        <tr className="align-middle">
                                            <td className="tabular whitespace-nowrap px-4 py-3 text-fg-muted">{fmtDateTime(p.createdAt)}</td>
                                            <td className="px-4 py-3">
                                                <p className="font-medium text-fg">{p.user?.name || 'Deleted user'}</p>
                                                <p className="text-[12px] text-fg-subtle">{p.user?.email}</p>
                                            </td>
                                            <td className="px-4 py-3">
                                                <p className="flex items-center gap-1.5 whitespace-nowrap font-medium text-fg">
                                                    <MethodBadge type={p.method} logo={logos[p.methodId]} size="sm" /> {p.methodLabel}
                                                </p>
                                                <p className="tabular mt-0.5 font-mono text-[12px] text-fg-subtle">{p.senderNumber}</p>
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-3 text-fg">{p.planName}</td>
                                            <td className="whitespace-nowrap px-4 py-3">
                                                <span className="font-mono text-fg">{p.trxId}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => navigator.clipboard?.writeText(p.trxId).catch(() => {})}
                                                    className="btn btn-ghost btn-icon btn-sm ml-1 align-middle"
                                                    aria-label={`Copy transaction ID ${p.trxId}`}
                                                    title="Copy transaction ID"
                                                >
                                                    <Copy />
                                                </button>
                                            </td>
                                            <td className="tabular whitespace-nowrap px-4 py-3">{formatBdt(p.amount)}</td>
                                            <td className="px-4 py-3 text-right">
                                                {p.status === 'pending' ? (
                                                    <div className="flex justify-end gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setRejecting({ id: p.id, reason: '' })}
                                                            disabled={busyId === p.id}
                                                            className="btn btn-secondary btn-sm"
                                                        >
                                                            <X /> Reject
                                                        </button>
                                                        <button type="button" onClick={() => approve(p)} disabled={busyId === p.id} className="btn btn-primary btn-sm">
                                                            {busyId === p.id ? <Loader className="animate-spin" /> : <Check />} Approve
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div>
                                                        <span className={`badge capitalize ${STATUS_BADGE[p.status]}`}>{p.status}</span>
                                                        <p className="mt-1 text-[12px] text-fg-subtle">
                                                            {p.status === 'approved' && p.grantedUntil && <>{p.planName} until {fmtDate(p.grantedUntil)} · </>}
                                                            {p.status === 'rejected' && p.rejectReason && <>{p.rejectReason} · </>}
                                                            {p.reviewedBy?.name || 'admin'}, {fmtDate(p.reviewedAt)}
                                                        </p>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                        {rejecting?.id === p.id && (
                                            <tr className="bg-bg-subtle">
                                                <td colSpan={7} className="px-4 py-3">
                                                    <form onSubmit={reject} className="flex flex-wrap items-end gap-2">
                                                        <div className="min-w-[16rem] flex-1">
                                                            <label htmlFor={`reject-${p.id}`} className="field-label">Reason (shown to the user)</label>
                                                            <input
                                                                id={`reject-${p.id}`}
                                                                autoFocus
                                                                value={rejecting.reason}
                                                                onChange={(e) => setRejecting((r) => ({ ...r, reason: e.target.value }))}
                                                                onKeyDown={(e) => e.key === 'Escape' && setRejecting(null)}
                                                                maxLength={200}
                                                                placeholder="e.g. Transaction not found, or wrong amount"
                                                                className="input"
                                                            />
                                                        </div>
                                                        <button type="button" onClick={() => setRejecting(null)} className="btn btn-ghost btn-sm">Cancel</button>
                                                        <button type="submit" disabled={busyId === p.id} className="btn btn-danger btn-sm">
                                                            {busyId === p.id ? <Loader className="animate-spin" /> : <X />} Reject payment
                                                        </button>
                                                    </form>
                                                </td>
                                            </tr>
                                        )}
                                    </React.Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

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

export default AdminPayments;
