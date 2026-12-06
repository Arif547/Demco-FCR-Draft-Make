// src/pages/Settings/BillingSection.jsx - your plan, choosing a paid plan and paying for it, payment history
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AlertCircle, Check, Clock, Crown, Info, Loader, X } from 'lucide-react';
import { billingApi } from '../../utils/api';
import useBillingConfig, { formatBdt } from '../../hooks/useBillingConfig';
import MethodBadge from '../../components/billing/MethodBadge';
import PayWithMethod from './PayWithMethod';
import { durationLabel, membersLabel, periodLabel, planBullets, projectsLabel } from '../../utils/plans';

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const daysLeft = (d) => Math.max(0, Math.ceil((new Date(d) - Date.now()) / 86400000));

const STATUS_BADGE = {
    pending: { cls: 'badge-amber', label: 'Checking' },
    approved: { cls: 'badge-green', label: 'Approved' },
    rejected: { cls: 'badge-red', label: 'Rejected' },
};

/** "bKash, Nagad or bank transfer" */
const listNames = (names) => {
    const unique = [...new Set(names)];
    return unique.length <= 1 ? unique.join('') : `${unique.slice(0, -1).join(', ')} or ${unique[unique.length - 1]}`;
};

const BillingSection = ({ user, refreshProfile }) => {
    const { config, error: configError } = useBillingConfig();
    const [payments, setPayments] = useState(null);
    const [message, setMessage] = useState(null);
    const [searchParams] = useSearchParams();
    // ?plan=<key> (from the pricing cards on the home page) picks that plan first
    const [chosenKey, setChosenKey] = useState(searchParams.get('plan'));

    const isPaid = Boolean(user?.isPaidPlan);
    const pending = payments?.find((p) => p.status === 'pending');
    const forSale = useMemo(() => (config?.plans || []).filter((p) => !p.isFree), [config]);
    // Default pick: the plan they are on, else the popular one, else the first
    const chosen = forSale.find((p) => p.key === chosenKey)
        || forSale.find((p) => p.key === user?.plan)
        || forSale.find((p) => p.popular)
        || forSale[0];
    const stacks = chosen && isPaid && chosen.key === user?.plan;
    const switching = chosen && isPaid && chosen.key !== user?.plan;

    const loadPayments = useCallback(async () => {
        try {
            const data = await billingApi.getPayments();
            setPayments(data.payments);
        } catch (err) {
            setPayments([]);
            setMessage({ type: 'error', text: err.message });
        }
    }, []);

    // Load history, and pick up a plan change an admin just made
    useEffect(() => {
        loadPayments();
        refreshProfile?.();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- once when the tab opens
    }, []);

    /** @returns {Promise<boolean>} true when the payment was accepted */
    const submitPayment = async (data) => {
        setMessage(null);
        try {
            await billingApi.submitPayment({ ...data, planKey: chosen.key });
            setMessage({ type: 'success', text: 'Thanks! We’ve received your payment details and will confirm them soon.' });
            await loadPayments();
            return true;
        } catch (err) {
            setMessage({ type: 'error', text: err.message || 'Could not submit the payment' });
            return false;
        }
    };

    const methodNames = listNames((config?.methods || []).map((m) => m.name));
    const limit = user?.maxProjects;

    return (
        <div className="animate-in space-y-6">
            {/* Current plan */}
            <section className="card">
                <div className="card-header">
                    <h2 className="heading-sm">Plan</h2>
                    <p className="copy mt-1">Your plan and what you’ve used.</p>
                </div>
                <div className="grid gap-4 p-5 sm:grid-cols-3">
                    <div className="rounded-lg border border-border bg-bg-subtle p-4">
                        <p className="text-[13px] text-fg-muted">Current plan</p>
                        <p className="heading-md mt-1 flex items-center gap-2">
                            {isPaid && <Crown className="h-5 w-5 text-warning" aria-hidden="true" />} {user?.planName || 'Free'}
                        </p>
                    </div>
                    <div className="rounded-lg border border-border bg-bg-subtle p-4">
                        <p className="text-[13px] text-fg-muted">{isPaid ? `${user.planName} until` : 'Plan length'}</p>
                        <p className="heading-md tabular mt-1">{isPaid && user?.planExpiresAt ? fmtDate(user.planExpiresAt) : 'No end'}</p>
                        {isPaid && user?.planExpiresAt && (
                            <p className="tabular mt-1 text-[12px] text-fg-subtle">{daysLeft(user.planExpiresAt)} days left</p>
                        )}
                    </div>
                    <div className="rounded-lg border border-border bg-bg-subtle p-4">
                        <p className="text-[13px] text-fg-muted">Projects used</p>
                        <p className="heading-md tabular mt-1">
                            {user?.projectCount || 0}
                            <span className="ml-1 text-sm font-normal tracking-normal text-fg-subtle">/ {limit == null ? '∞' : limit}</span>
                        </p>
                        {user?.planInfo && <p className="mt-1 text-[12px] text-fg-subtle">{membersLabel(user.planInfo.maxMembers)}</p>}
                    </div>
                </div>
                {user?.planExpired && (
                    <div className="px-5 pb-5">
                        <div className="note note-warning">
                            <AlertCircle aria-hidden="true" />
                            <span>
                                Your {user.expiredPlanName || 'paid'} plan ended on {fmtDate(user.planExpiresAt)}. You’re on {user.planName} now. Choose a plan below to get more again.
                            </span>
                        </div>
                    </div>
                )}
            </section>

            {/* Choose a plan */}
            <section className="card" aria-labelledby="upgrade-title">
                <div className="card-header">
                    <h2 id="upgrade-title" className="heading-sm">{isPaid ? 'Renew or change your plan' : 'Upgrade your plan'}</h2>
                    <p className="copy mt-1">
                        {`Pick a plan, pay${methodNames ? ` with ${methodNames}` : ''}, and we’ll confirm your payment and switch you over.`}
                    </p>
                </div>

                <div className="p-5">
                    {!config && !configError && (
                        <div className="flex items-center gap-2 text-sm text-fg-muted"><Loader className="h-4 w-4 animate-spin" /> Loading…</div>
                    )}
                    {configError && <div className="note note-error"><AlertCircle /><span>{configError}</span></div>}

                    {config && (!config.enabled || forSale.length === 0) && (
                        <div className="note note-warning">
                            <AlertCircle aria-hidden="true" />
                            <span>Payments aren’t open yet. Please contact support to upgrade.</span>
                        </div>
                    )}

                    {config?.enabled && forSale.length > 0 && (
                        <fieldset>
                            <legend className="sr-only">Choose a plan</legend>
                            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                                {forSale.map((p) => {
                                    const active = chosen?.key === p.key;
                                    const mine = isPaid && user?.plan === p.key;
                                    return (
                                        <button
                                            key={p.key}
                                            type="button"
                                            onClick={() => setChosenKey(p.key)}
                                            aria-pressed={active}
                                            className={`flex flex-col rounded-lg border p-4 text-left transition-colors ${
                                                active ? 'border-fg bg-bg-subtle' : 'border-border hover:border-border-strong'
                                            }`}
                                        >
                                            <span className="flex items-center justify-between gap-2">
                                                <span className="text-sm font-medium text-fg">{p.name}</span>
                                                <span className="flex gap-1.5">
                                                    {mine && <span className="badge badge-green">Your plan</span>}
                                                    {p.popular && !mine && <span className="badge badge-blue">Popular</span>}
                                                </span>
                                            </span>
                                            <span className="mt-2 flex items-baseline gap-1">
                                                <span className="heading-md tabular">{formatBdt(p.priceBdt)}</span>
                                                <span className="text-[13px] text-fg-muted">{periodLabel(p.durationDays)}</span>
                                            </span>
                                            {p.description && <span className="mt-1 text-[13px] text-fg-muted">{p.description}</span>}
                                            <ul className="mt-3 space-y-1.5 text-[13px]">
                                                {planBullets(p).map((b) => (
                                                    <li key={b} className="flex items-center gap-2">
                                                        <Check className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" /> {b}
                                                    </li>
                                                ))}
                                            </ul>
                                        </button>
                                    );
                                })}
                            </div>
                        </fieldset>
                    )}

                    {config?.enabled && chosen && pending && (
                        <div className="note mt-5">
                            <Clock aria-hidden="true" />
                            <span>
                                We’re checking your {pending.methodLabel} payment for {pending.planName || 'your plan'} (ID{' '}
                                <span className="font-mono">{pending.trxId}</span>, sent {fmtDate(pending.createdAt)}). Your plan changes as soon as it’s confirmed, usually within a day.
                            </span>
                        </div>
                    )}

                    {config?.enabled && chosen && !pending && payments && (
                        <div className="mt-5 space-y-5">
                            <div className="note">
                                <Info aria-hidden="true" />
                                <span>
                                    {stacks && <>This adds {durationLabel(chosen.durationDays)} to your {chosen.name} plan, after {fmtDate(user.planExpiresAt)}.</>}
                                    {switching && <>{chosen.name} starts as soon as we confirm your payment. The time left on {user.planName} isn’t carried over.</>}
                                    {!stacks && !switching && <>{chosen.name} lasts {durationLabel(chosen.durationDays)} from the day we confirm your payment: {projectsLabel(chosen.maxProjects).toLowerCase()}, {membersLabel(chosen.maxMembers)}.</>}
                                </span>
                            </div>
                            <PayWithMethod key={chosen.key} plan={chosen} config={config} onSubmit={submitPayment} />
                        </div>
                    )}

                    {message && (
                        <div className={`note mt-4 ${message.type === 'success' ? 'note-success' : 'note-error'}`} role={message.type === 'success' ? 'status' : 'alert'}>
                            {message.type === 'success' ? <Check /> : <AlertCircle />}
                            <span>{message.text}</span>
                        </div>
                    )}
                </div>
            </section>

            {/* History */}
            {payments?.length > 0 && (
                <section className="card" aria-labelledby="payments-title">
                    <div className="card-header">
                        <h2 id="payments-title" className="heading-sm">Payment history</h2>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-[13px]">
                            <thead>
                                <tr className="border-b border-border text-left text-[12px] text-fg-subtle">
                                    <th className="px-5 py-2 font-medium">Date</th>
                                    <th className="px-5 py-2 font-medium">Plan</th>
                                    <th className="px-5 py-2 font-medium">Method</th>
                                    <th className="px-5 py-2 font-medium">Transaction ID</th>
                                    <th className="px-5 py-2 font-medium">Amount</th>
                                    <th className="px-5 py-2 font-medium">Status</th>
                                    <th className="px-5 py-2 font-medium">Note</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {payments.map((p) => (
                                    <tr key={p.id}>
                                        <td className="tabular whitespace-nowrap px-5 py-2.5 text-fg-muted">{fmtDate(p.createdAt)}</td>
                                        <td className="whitespace-nowrap px-5 py-2.5">{p.planName || 'Pro'}</td>
                                        <td className="whitespace-nowrap px-5 py-2.5">
                                            <span className="inline-flex items-center gap-1.5">
                                                <MethodBadge
                                                    type={p.method}
                                                    logo={config?.methods?.find((m) => m.id === p.methodId)?.logo}
                                                    size="sm"
                                                />{' '}
                                                {p.methodLabel}
                                            </span>
                                        </td>
                                        <td className="px-5 py-2.5 font-mono">{p.trxId}</td>
                                        <td className="tabular whitespace-nowrap px-5 py-2.5">{formatBdt(p.amount)}</td>
                                        <td className="px-5 py-2.5">
                                            <span className={`badge ${STATUS_BADGE[p.status]?.cls || ''}`}>{STATUS_BADGE[p.status]?.label || p.status}</span>
                                        </td>
                                        <td className="px-5 py-2.5 text-fg-muted">
                                            {p.status === 'approved' && p.grantedUntil && <>{p.planName || 'Plan'} until {fmtDate(p.grantedUntil)}</>}
                                            {p.status === 'rejected' && (
                                                <span className="inline-flex items-center gap-1">
                                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                                    {p.rejectReason || 'Payment could not be verified'}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
        </div>
    );
};

export default BillingSection;
