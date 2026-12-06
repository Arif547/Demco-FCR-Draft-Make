// src/pages/Admin/AdminUsers.jsx - find users and change their plan by hand
import React, { useCallback, useEffect, useState } from 'react';
import { Activity, AlertCircle, Ban, Check, ChevronLeft, ChevronRight, Crown, Gauge, Loader, Pencil, Search, Shield, UserCheck, Users } from 'lucide-react';
import { adminApi } from '../../utils/api';
import { durationLabel } from '../../utils/plans';
import UserUsage from './UserUsage';
import { DAY_MS, daysLeft, fmtDate, nextExpiry, timeAgo, toDateInput } from './adminFormat';

const BASE_FILTERS = [
    ['all', 'All'],
    ['paid', 'Paying'],
    ['expiring', 'Ending soon'],
];

const PlanCell = ({ user }) => {
    if (user.isPaidPlan) {
        const left = daysLeft(user.planExpiresAt);
        return (
            <div>
                <span className="badge badge-amber"><Crown aria-hidden="true" /> {user.planName}</span>
                <p className={`tabular mt-1 text-[12px] ${left <= 14 ? 'text-warning' : 'text-fg-subtle'}`}>
                    until {fmtDate(user.planExpiresAt)} · {left} d
                </p>
            </div>
        );
    }
    return (
        <div>
            <span className="badge badge-outline">{user.planName}</span>
            {user.planExpired && <p className="mt-1 text-[12px] text-fg-subtle">{user.expiredPlanName} ended {fmtDate(user.planExpiresAt)}</p>}
        </div>
    );
};

/** Inline editor: choose a plan, and until when for a paid one */
const PlanEditor = ({ user, plans, onSaved, onCancel }) => {
    const firstPaid = plans.find((p) => p.key !== 'free');
    const [plan, setPlan] = useState(plans.some((p) => p.key === user.plan) ? user.plan : 'free');
    const chosen = plans.find((p) => p.key === plan) || plans[0];
    const isFree = chosen?.key === 'free';
    const [until, setUntil] = useState(toDateInput(user.isPaidPlan ? user.planExpiresAt : nextExpiry(user, firstPaid?.durationDays || 365, firstPaid?.key)));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const tomorrow = toDateInput(Date.now() + DAY_MS);

    const choose = (key) => {
        setPlan(key);
        const next = plans.find((p) => p.key === key);
        // Suggest an end date from the plan's length when it isn't the plan they are on now
        if (next && next.key !== 'free' && key !== user.plan) setUntil(toDateInput(nextExpiry(user, next.durationDays, key)));
    };

    const save = async (e) => {
        e.preventDefault();
        if (isFree && user.isPaidPlan && !window.confirm(`End ${user.name}’s ${user.planName} plan now?`)) return;
        setSaving(true);
        setError(null);
        try {
            const res = await adminApi.setUserPlan(user.id, isFree ? { plan } : { plan, planExpiresAt: until });
            onSaved(res.user);
        } catch (err) {
            setError(err.message);
            setSaving(false);
        }
    };

    return (
        <form onSubmit={save} className="flex flex-wrap items-end gap-3">
            <div>
                <label htmlFor={`plan-${user.id}`} className="field-label">Plan</label>
                <select id={`plan-${user.id}`} value={plan} onChange={(e) => choose(e.target.value)} className="input h-8 w-auto py-0">
                    {plans.map((p) => (
                        <option key={p.key} value={p.key}>{p.name}{p.enabled || p.isFree ? '' : ' (off sale)'}</option>
                    ))}
                </select>
            </div>
            {!isFree && (
                <div>
                    <label htmlFor={`until-${user.id}`} className="field-label">{chosen.name} until</label>
                    <div className="flex items-center gap-2">
                        <input
                            id={`until-${user.id}`}
                            type="date"
                            min={tomorrow}
                            value={until}
                            onChange={(e) => setUntil(e.target.value)}
                            required
                            className="input h-8 w-auto py-0"
                        />
                        <button type="button" onClick={() => setUntil(toDateInput(nextExpiry(user, chosen.durationDays, chosen.key)))} className="btn btn-ghost btn-sm">
                            +{durationLabel(chosen.durationDays)}
                        </button>
                    </div>
                </div>
            )}
            <div className="flex gap-2">
                <button type="button" onClick={onCancel} className="btn btn-ghost btn-sm">Cancel</button>
                <button type="submit" disabled={saving || (!isFree && !until)} className="btn btn-primary btn-sm">
                    {saving ? <Loader className="animate-spin" /> : <Check />} Save plan
                </button>
            </div>
            {error && <p className="w-full text-[12px] text-danger" role="alert">{error}</p>}
        </form>
    );
};

/** Inline editor: give this one person more (or fewer) projects or team members than their plan */
const LimitsEditor = ({ user, onSaved, onCancel }) => {
    const current = user.limitOverrides || {};
    // 'plan' follows the plan, 'unlimited', or 'custom' with a number
    const [mode, setMode] = useState(current.maxProjects === 'unlimited' ? 'unlimited' : typeof current.maxProjects === 'number' ? 'custom' : 'plan');
    const [projects, setProjects] = useState(typeof current.maxProjects === 'number' ? String(current.maxProjects) : String(user.maxProjects ?? 5));
    const [membersOn, setMembersOn] = useState(typeof current.maxMembers === 'number');
    const [members, setMembers] = useState(String(typeof current.maxMembers === 'number' ? current.maxMembers : user.maxMembers ?? 2));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        setError(null);
        try {
            const res = await adminApi.setUserLimits(user.id, {
                maxProjects: mode === 'plan' ? null : mode === 'unlimited' ? 'unlimited' : Number(projects),
                maxMembers: membersOn ? Number(members) : null,
            });
            onSaved(res.user);
        } catch (err) {
            setError(err.message);
            setSaving(false);
        }
    };

    return (
        <form onSubmit={save} className="flex flex-wrap items-end gap-4">
            <div>
                <p className="field-label">Projects</p>
                <div className="flex flex-wrap items-center gap-2">
                    <div className="segmented" role="group" aria-label="Project limit">
                        <button type="button" aria-pressed={mode === 'plan'} onClick={() => setMode('plan')}>
                            Plan ({user.planProjects === null ? 'unlimited' : user.planProjects})
                        </button>
                        <button type="button" aria-pressed={mode === 'custom'} onClick={() => setMode('custom')}>Set a number</button>
                        <button type="button" aria-pressed={mode === 'unlimited'} onClick={() => setMode('unlimited')}>Unlimited</button>
                    </div>
                    {mode === 'custom' && (
                        <input
                            type="number" min="0" max="10000" value={projects} onChange={(e) => setProjects(e.target.value)}
                            className="input h-8 w-24 py-0" aria-label="Number of projects" required
                        />
                    )}
                </div>
            </div>
            <div>
                <p className="field-label">Team members</p>
                <div className="flex items-center gap-2">
                    <label className="flex items-center gap-2 text-[13px]">
                        <input type="checkbox" checked={membersOn} onChange={(e) => setMembersOn(e.target.checked)} />
                        Set a number (plan: {user.planMembers})
                    </label>
                    {membersOn && (
                        <input
                            type="number" min="1" max="100" value={members} onChange={(e) => setMembers(e.target.value)}
                            className="input h-8 w-20 py-0" aria-label="Number of team members" required
                        />
                    )}
                </div>
            </div>
            <div className="flex gap-2">
                <button type="button" onClick={onCancel} className="btn btn-ghost btn-sm">Cancel</button>
                <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
                    {saving ? <Loader className="animate-spin" /> : <Check />} Save limits
                </button>
            </div>
            {error && <p className="w-full text-[12px] text-danger" role="alert">{error}</p>}
        </form>
    );
};

const AdminUsers = ({ initialPlan = 'all', onChanged }) => {
    const [plan, setPlan] = useState(initialPlan);
    const [searchInput, setSearchInput] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [usageId, setUsageId] = useState(null);
    const [limitsId, setLimitsId] = useState(null);
    const [sort, setSort] = useState('new');
    const [message, setMessage] = useState(null);
    const [plans, setPlans] = useState([]);

    // Search after a short pause in typing
    useEffect(() => {
        const t = setTimeout(() => {
            setSearch(searchInput.trim());
            setPage(1);
        }, 300);
        return () => clearTimeout(t);
    }, [searchInput]);

    useEffect(() => {
        setPlan(initialPlan);
        setPage(1);
    }, [initialPlan]);

    useEffect(() => {
        adminApi.getPlans().then((d) => setPlans(d.plans)).catch(() => {});
    }, []);

    const load = useCallback(async () => {
        setError(null);
        try {
            setData(await adminApi.getUsers({ search, plan, sort, page, limit: 25 }));
        } catch (err) {
            setError(err.message);
        }
    }, [search, plan, sort, page]);

    useEffect(() => {
        load();
    }, [load]);

    // Suspend or reactivate an account
    const toggleStatus = async (u) => {
        const suspending = u.isActive !== false;
        if (suspending && !window.confirm(`Suspend ${u.name} (${u.email})? They will be locked out of the app. Their projects are kept.`)) return;
        setMessage(null);
        setError(null);
        try {
            await adminApi.setUserStatus(u.id, !suspending);
            setMessage(suspending ? `${u.name} is suspended.` : `${u.name} can use the app again.`);
            load();
        } catch (err) {
            setError(err.message);
        }
    };

    const onLimitsSaved = (updated) => {
        setLimitsId(null);
        setMessage(`Limits saved for ${updated.name}.`);
        load();
    };

    const onSaved = (updated) => {
        setEditingId(null);
        setMessage(
            updated.isPaidPlan
                ? `${updated.name} is on ${updated.planName} until ${fmtDate(updated.planExpiresAt)}.`
                : `${updated.name} is on the ${updated.planName} plan now.`
        );
        load();
        onChanged?.();
    };

    return (
        <div className="animate-in space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative w-full sm:max-w-xs">
                    <label htmlFor="admin-user-search" className="sr-only">Search users by name or email</label>
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
                    <input
                        id="admin-user-search"
                        value={searchInput}
                        onChange={(e) => setSearchInput(e.target.value)}
                        placeholder="Search name or email"
                        className="input pl-9"
                    />
                </div>
                <div className="segmented" role="group" aria-label="Order">
                    <button type="button" aria-pressed={sort === 'new'} onClick={() => { setSort('new'); setPage(1); }}>Newest</button>
                    <button type="button" aria-pressed={sort === 'active'} onClick={() => { setSort('active'); setPage(1); }}>Most recently active</button>
                </div>
                <div className="segmented" role="group" aria-label="Plan">
                    {[...BASE_FILTERS, ...plans.map((p) => [p.key, p.name])].map(([id, label]) => (
                        <button
                            key={id}
                            type="button"
                            aria-pressed={plan === id}
                            onClick={() => {
                                setPlan(id);
                                setPage(1);
                            }}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {message && <div className="note note-success" role="status"><Check /><span>{message}</span></div>}
            {error && <div className="note note-error" role="alert"><AlertCircle /><span>{error}</span></div>}

            <div className="card overflow-hidden">
                {!data ? (
                    <div className="flex items-center justify-center gap-2 p-10 text-sm text-fg-muted"><Loader className="h-4 w-4 animate-spin" /> Loading…</div>
                ) : data.users.length === 0 ? (
                    <div className="flex flex-col items-center gap-2 p-10 text-sm text-fg-muted">
                        <Users className="h-5 w-5" aria-hidden="true" /> No users match.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-[13px]">
                            <thead>
                                <tr className="border-b border-border bg-bg-subtle text-left text-[12px] text-fg-subtle">
                                    <th className="px-4 py-2 font-medium">User</th>
                                    <th className="px-4 py-2 font-medium">Plan</th>
                                    <th className="px-4 py-2 font-medium">Projects</th>
                                    <th className="px-4 py-2 font-medium">Boxes copied</th>
                                    <th className="px-4 py-2 font-medium">Last active</th>
                                    <th className="px-4 py-2 font-medium">Joined</th>
                                    <th className="px-4 py-2" aria-label="Actions" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {data.users.map((u) => (
                                    <React.Fragment key={u.id}>
                                        <tr className="align-middle">
                                            <td className="px-4 py-3">
                                                <p className="flex items-center gap-1.5 font-medium text-fg">
                                                    {u.name}
                                                    {u.isAdmin && <Shield className="h-3.5 w-3.5 text-accent" aria-label="Admin" />}
                                                    {u.isActive === false && <span className="badge badge-red"><Ban aria-hidden="true" /> Suspended</span>}
                                                </p>
                                                <p className="text-[12px] text-fg-subtle">{u.email}</p>
                                            </td>
                                            <td className="px-4 py-3"><PlanCell user={u} /></td>
                                            <td className="tabular px-4 py-3">
                                                {u.projectCount}
                                                <span className="text-fg-subtle"> / {u.maxProjects ?? '∞'}</span>
                                                {u.limitOverrides?.maxProjects != null && <span className="badge badge-outline ml-1.5" title="Set by an admin, not the plan">custom</span>}
                                            </td>
                                            <td className="tabular px-4 py-3">
                                                {u.usage.copied}
                                                <span className="text-fg-subtle"> / {u.usage.boxes}</span>
                                            </td>
                                            <td className="whitespace-nowrap px-4 py-3 text-fg-muted">
                                                {timeAgo(u.lastActiveAt || u.lastLoginAt)}
                                                <p className="tabular text-[12px] text-fg-subtle">{u.activeDays30} d active (30 d)</p>
                                            </td>
                                            <td className="tabular whitespace-nowrap px-4 py-3 text-fg-muted">{fmtDate(u.createdAt)}</td>
                                            <td className="whitespace-nowrap px-4 py-3 text-right">
                                                <button
                                                    type="button"
                                                    onClick={() => setUsageId(usageId === u.id ? null : u.id)}
                                                    aria-expanded={usageId === u.id}
                                                    className="btn btn-ghost btn-sm"
                                                >
                                                    <Activity /> Usage
                                                </button>
                                                {editingId !== u.id && (
                                                    <button type="button" onClick={() => { setEditingId(u.id); setLimitsId(null); setMessage(null); }} className="btn btn-ghost btn-sm">
                                                        <Pencil /> Plan
                                                    </button>
                                                )}
                                                {limitsId !== u.id && (
                                                    <button type="button" onClick={() => { setLimitsId(u.id); setEditingId(null); setMessage(null); }} className="btn btn-ghost btn-sm">
                                                        <Gauge /> Limits
                                                    </button>
                                                )}
                                                {!u.isAdmin && (
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleStatus(u)}
                                                        className={`btn btn-ghost btn-sm ${u.isActive === false ? '' : 'text-danger'}`}
                                                    >
                                                        {u.isActive === false ? <><UserCheck /> Reactivate</> : <><Ban /> Suspend</>}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                        {usageId === u.id && (
                                            <tr className="bg-bg-subtle">
                                                <td colSpan={7} className="px-4 py-4">
                                                    <UserUsage userId={u.id} />
                                                </td>
                                            </tr>
                                        )}
                                        {limitsId === u.id && (
                                            <tr className="bg-bg-subtle">
                                                <td colSpan={7} className="px-4 py-3">
                                                    <LimitsEditor user={u} onSaved={onLimitsSaved} onCancel={() => setLimitsId(null)} />
                                                </td>
                                            </tr>
                                        )}
                                        {editingId === u.id && (
                                            <tr className="bg-bg-subtle">
                                                <td colSpan={7} className="px-4 py-3">
                                                    <PlanEditor user={u} plans={plans} onSaved={onSaved} onCancel={() => setEditingId(null)} />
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

            {data && (
                <div className="flex items-center justify-between gap-2 text-[13px] text-fg-muted">
                    <span className="tabular">{data.total} {data.total === 1 ? 'user' : 'users'}</span>
                    {data.pages > 1 && (
                        <div className="flex items-center gap-2">
                            <span className="tabular">Page {data.page} of {data.pages}</span>
                            <button type="button" onClick={() => setPage((n) => n - 1)} disabled={page <= 1} className="btn btn-secondary btn-sm btn-icon" aria-label="Previous page"><ChevronLeft /></button>
                            <button type="button" onClick={() => setPage((n) => n + 1)} disabled={page >= data.pages} className="btn btn-secondary btn-sm btn-icon" aria-label="Next page"><ChevronRight /></button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default AdminUsers;
