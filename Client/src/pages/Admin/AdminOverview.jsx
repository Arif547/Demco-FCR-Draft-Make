// src/pages/Admin/AdminOverview.jsx - headline numbers and the payment setup
import React from 'react';
import { AlertCircle, ArrowRight, Crown, FolderOpen, Hourglass, Landmark, Layers, Receipt, Users, Wallet } from 'lucide-react';
import { formatBdt } from '../../hooks/useBillingConfig';
import BillingSetup from './BillingSetup';

const Stat = ({ icon, label, value, sub, onClick, highlight }) => {
    const body = (
        <>
            <div className="flex items-center justify-between">
                <p className="text-[13px] text-fg-muted">{label}</p>
                {React.createElement(icon, { className: `h-4 w-4 ${highlight ? 'text-warning' : 'text-fg-subtle'}`, 'aria-hidden': true })}
            </div>
            <p className="heading-lg tabular mt-2">{value}</p>
            {sub && <p className="mt-1 text-[12px] text-fg-subtle">{sub}</p>}
        </>
    );
    const cls = `card p-4 text-left ${highlight ? 'border-warning/50' : ''}`;
    return onClick ? (
        <button type="button" onClick={onClick} className={`${cls} transition-colors hover:border-border-strong`}>
            {body}
        </button>
    ) : (
        <div className={cls}>{body}</div>
    );
};

/** Who is on which plan, and what each plan has earned */
const PlanBreakdown = ({ plans, total, goTo }) => (
    <section className="card" aria-labelledby="plan-breakdown-title">
        <div className="card-header flex items-center justify-between gap-3">
            <h2 id="plan-breakdown-title" className="heading-sm">Users by plan</h2>
            <button type="button" onClick={() => goTo('plans')} className="btn btn-ghost btn-sm"><Layers /> Manage plans</button>
        </div>
        <ul className="divide-y divide-border">
            {plans.map((p) => {
                const share = total > 0 ? Math.round((p.users / total) * 100) : 0;
                return (
                    <li key={p.key}>
                        <button type="button" onClick={() => goTo('users', { plan: p.key })} className="block w-full px-5 py-3 text-left transition-colors hover:bg-bg-subtle">
                            <span className="flex items-baseline justify-between gap-3 text-sm">
                                <span className="font-medium text-fg">
                                    {p.name}
                                    {!p.enabled && p.priceBdt > 0 && <span className="ml-2 text-[12px] font-normal text-fg-subtle">off sale</span>}
                                </span>
                                <span className="tabular text-fg-muted">
                                    {p.users} {p.users === 1 ? 'user' : 'users'}
                                    {p.revenue > 0 && <> · {formatBdt(p.revenue)}</>}
                                </span>
                            </span>
                            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-bg-subtle" aria-hidden="true">
                                <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(share, p.users > 0 ? 3 : 0)}%` }} />
                            </span>
                        </button>
                    </li>
                );
            })}
        </ul>
    </section>
);

/** Money received per month, last six months */
const RevenueChart = ({ months }) => {
    const max = Math.max(...months.map((m) => m.total), 1);
    return (
        <section className="card" aria-labelledby="revenue-title">
            <div className="card-header">
                <h2 id="revenue-title" className="heading-sm">Received per month</h2>
            </div>
            <div className="flex h-44 items-end gap-3 px-5 pb-4 pt-6">
                {months.map((m) => (
                    <div key={`${m.year}-${m.label}`} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                        <span className="tabular text-[11px] text-fg-subtle">{m.total > 0 ? formatBdt(m.total) : ''}</span>
                        <div
                            className={`w-full rounded-t ${m.total > 0 ? 'bg-accent' : 'bg-border'}`}
                            style={{ height: `${m.total > 0 ? Math.max((m.total / max) * 100, 4) : 2}%` }}
                            title={`${m.label} ${m.year}: ${formatBdt(m.total)} from ${m.count} ${m.count === 1 ? 'payment' : 'payments'}`}
                        />
                        <span className="text-[12px] text-fg-muted">{m.label}</span>
                    </div>
                ))}
            </div>
        </section>
    );
};

const AdminOverview = ({ stats, goTo, onBillingChange }) => {
    if (!stats) return null;
    const { billing } = stats;

    return (
        <div className="animate-in space-y-6">
            {stats.pendingPayments > 0 && (
                <button
                    type="button"
                    onClick={() => goTo('payments')}
                    className="note note-warning w-full text-left transition-opacity hover:opacity-90"
                >
                    <AlertCircle aria-hidden="true" />
                    <span className="flex-1">
                        <strong className="font-medium">{stats.pendingPayments}</strong>{' '}
                        {stats.pendingPayments === 1 ? 'payment is' : 'payments are'} waiting to be checked.
                    </span>
                    <ArrowRight aria-hidden="true" />
                </button>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Stat
                    icon={Receipt}
                    label="Payments to check"
                    value={stats.pendingPayments}
                    highlight={stats.pendingPayments > 0}
                    onClick={() => goTo('payments')}
                />
                <Stat
                    icon={Wallet}
                    label="Received this month"
                    value={formatBdt(stats.revenueThisMonth)}
                    sub={`${stats.paymentsThisMonth} approved ${stats.paymentsThisMonth === 1 ? 'payment' : 'payments'}`}
                />
                <Stat
                    icon={Landmark}
                    label="Received in total"
                    value={formatBdt(stats.revenueTotal)}
                    sub={`${stats.paymentsTotal} approved ${stats.paymentsTotal === 1 ? 'payment' : 'payments'}`}
                />
                <Stat icon={Crown} label="Paying users" value={stats.paidUsers} onClick={() => goTo('users', { plan: 'paid' })} />
                <Stat
                    icon={Hourglass}
                    label="Plans ending in 14 days"
                    value={stats.expiringSoon}
                    onClick={() => goTo('users', { plan: 'expiring' })}
                />
                <Stat
                    icon={Users}
                    label="Users"
                    value={stats.totalUsers}
                    sub={`${stats.newUsers7d} new this week, ${stats.newUsers30d} in 30 days`}
                    onClick={() => goTo('users')}
                />
                <Stat
                    icon={FolderOpen}
                    label="Projects"
                    value={stats.projects}
                    sub={stats.unownedProjects > 0 ? `${stats.unownedProjects} have no owner` : undefined}
                    highlight={stats.unownedProjects > 0}
                    onClick={stats.unownedProjects > 0 ? () => goTo('projects') : undefined}
                />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <PlanBreakdown plans={stats.planBreakdown} total={stats.totalUsers} goTo={goTo} />
                <RevenueChart months={stats.revenueMonths} />
            </div>

            <BillingSetup billing={billing} onChange={onBillingChange} />
        </div>
    );
};

export default AdminOverview;
