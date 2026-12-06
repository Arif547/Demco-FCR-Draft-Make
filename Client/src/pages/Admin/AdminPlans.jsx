// src/pages/Admin/AdminPlans.jsx - pricing plans: price, length, limits and feature switches, edited by an admin
import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, ChevronLeft, ChevronRight, Crown, EyeOff, Loader, Lock, Pencil, Plus, Star, Trash2, Users } from 'lucide-react';
import { adminApi } from '../../utils/api';
import { clearBillingConfigCache, formatBdt } from '../../hooks/useBillingConfig';
import { durationLabel, membersLabel, periodLabel, projectsLabel } from '../../utils/plans';
import { Field, Switch } from './BillingSetup';
import { timeAgo } from './adminFormat';

const LENGTHS = [[30, '1 month'], [90, '3 months'], [180, '6 months'], [365, '1 year'], [730, '2 years']];

const blankPlan = () => ({
    key: null,
    name: '',
    description: '',
    priceBdt: '',
    durationDays: 365,
    maxProjects: '',
    unlimitedProjects: true,
    maxMembers: 2,
    features: { customFormats: true, companyDetails: true },
    perksText: '',
    enabled: true,
    popular: false,
    isFree: false,
});

const toDraft = (p) => ({
    key: p.key,
    name: p.name,
    description: p.description || '',
    priceBdt: String(p.priceBdt),
    durationDays: p.durationDays,
    maxProjects: p.maxProjects === null ? '' : String(p.maxProjects),
    unlimitedProjects: p.maxProjects === null,
    maxMembers: p.maxMembers,
    features: { ...p.features },
    perksText: (p.perks || []).join('\n'),
    enabled: p.enabled,
    popular: p.popular,
    isFree: p.isFree,
});

const toPayload = (d) => ({
    name: d.name,
    description: d.description,
    priceBdt: d.isFree ? 0 : d.priceBdt === '' ? '' : Number(d.priceBdt),
    durationDays: d.isFree ? 0 : Number(d.durationDays),
    maxProjects: d.unlimitedProjects || d.maxProjects === '' ? null : Number(d.maxProjects),
    maxMembers: Number(d.maxMembers),
    features: d.features,
    perks: d.perksText.split('\n').map((x) => x.trim()).filter(Boolean),
    enabled: d.enabled,
    popular: d.popular,
});

const FEATURES = [
    ['customFormats', 'Custom FCR formats', 'Edit the FCR text and save named formats'],
    ['companyDetails', 'Company details', 'Company name, logo and registrations on exports'],
];

const PlanForm = ({ draft, setDraft, onSave, onCancel, saving, error }) => {
    const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }));
    const id = (k) => `plan-${k}`;
    const isNew = draft.key === null;

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                onSave();
            }}
            className="card space-y-5 p-5"
            aria-label={isNew ? 'New plan' : `Edit ${draft.name}`}
        >
            <p className="text-sm font-medium">{isNew ? 'Add a plan' : `Edit ${draft.name}`}</p>

            <div className="grid gap-4 sm:grid-cols-2">
                <Field id={id('name')} label="Plan name">
                    <input id={id('name')} value={draft.name} onChange={set('name')} maxLength={40} required placeholder="e.g. Business" className="input" />
                </Field>
                <Field id={id('desc')} label="Short description" hint="One line under the name.">
                    <input id={id('desc')} value={draft.description} onChange={set('description')} maxLength={200} placeholder="e.g. For growing export teams" className="input" />
                </Field>
            </div>

            {draft.isFree ? (
                <div className="note"><Lock aria-hidden="true" /><span>The Free plan costs nothing and never ends. You can change its limits.</span></div>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id={id('price')} label="Price (taka)" hint="For one payment. Payments already sent keep their price.">
                        <input id={id('price')} type="number" min={1} max={1000000} step={1} inputMode="numeric" value={draft.priceBdt} onChange={set('priceBdt')} required className="input tabular" />
                    </Field>
                    <Field id={id('days')} label="How long one payment lasts" hint={`${durationLabel(Number(draft.durationDays))} from the day it’s confirmed.`}>
                        <div className="flex flex-wrap items-center gap-2">
                            <input id={id('days')} type="number" min={1} max={3650} step={1} inputMode="numeric" value={draft.durationDays} onChange={set('durationDays')} required className="input tabular w-24" />
                            <span className="text-[13px] text-fg-muted">days</span>
                            <div className="segmented" role="group" aria-label="Quick lengths">
                                {LENGTHS.map(([days, label]) => (
                                    <button key={days} type="button" aria-pressed={Number(draft.durationDays) === days} onClick={() => setDraft((d) => ({ ...d, durationDays: days }))}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </Field>
                </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
                <Field id={id('projects')} label="Saved projects">
                    <div className="flex items-center gap-3">
                        <input
                            id={id('projects')}
                            type="number"
                            min={1}
                            step={1}
                            inputMode="numeric"
                            value={draft.unlimitedProjects ? '' : draft.maxProjects}
                            onChange={set('maxProjects')}
                            disabled={draft.unlimitedProjects}
                            required={!draft.unlimitedProjects}
                            placeholder="∞"
                            className="input tabular w-28"
                        />
                        <label className="flex items-center gap-2 text-[13px]">
                            <input
                                type="checkbox"
                                checked={draft.unlimitedProjects}
                                onChange={(e) => setDraft((d) => ({ ...d, unlimitedProjects: e.target.checked, maxProjects: e.target.checked ? '' : d.maxProjects || '10' }))}
                            />
                            Unlimited
                        </label>
                    </div>
                </Field>
                <Field id={id('members')} label="Team members" hint="Including the owner.">
                    <input id={id('members')} type="number" min={1} max={50} step={1} inputMode="numeric" value={draft.maxMembers} onChange={set('maxMembers')} required className="input tabular w-28" />
                </Field>
            </div>

            <fieldset>
                <legend className="field-label">Features</legend>
                <ul className="divide-y divide-border rounded-md border border-border">
                    {FEATURES.map(([key, label, hint]) => (
                        <li key={key} className="flex items-center justify-between gap-3 px-3 py-2.5">
                            <div>
                                <p className="text-sm">{label}</p>
                                <p className="text-[12px] text-fg-subtle">{hint}</p>
                            </div>
                            <Switch
                                on={draft.features[key]}
                                onClick={() => setDraft((d) => ({ ...d, features: { ...d.features, [key]: !d.features[key] } }))}
                                label={`${label} in this plan`}
                            />
                        </li>
                    ))}
                </ul>
            </fieldset>

            <Field id={id('perks')} label="Extra bullet points" hint="One per line, up to 8. Shown on the plan card after the limits above.">
                <textarea id={id('perks')} value={draft.perksText} onChange={set('perksText')} rows={3} placeholder={'Priority support\nOnboarding call'} className="input" />
            </Field>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                {!draft.isFree && (
                    <label className="flex items-center gap-2 text-sm">
                        <Switch on={draft.enabled} onClick={() => setDraft((d) => ({ ...d, enabled: !d.enabled }))} label="On sale" /> On sale
                    </label>
                )}
                {!draft.isFree && (
                    <label className="flex items-center gap-2 text-sm">
                        <Switch on={draft.popular} onClick={() => setDraft((d) => ({ ...d, popular: !d.popular }))} label="Mark as most popular" /> Most popular tag
                    </label>
                )}
            </div>

            {error && (
                <div className="note note-error" role="alert">
                    <AlertCircle aria-hidden="true" />
                    <span>{error}</span>
                </div>
            )}

            <div className="flex items-center gap-2">
                <button type="submit" disabled={saving} className="btn btn-primary btn-sm">
                    {saving ? <Loader className="animate-spin" /> : <Check />}
                    {saving ? 'Saving…' : isNew ? 'Add plan' : 'Save plan'}
                </button>
                <button type="button" onClick={onCancel} disabled={saving} className="btn btn-ghost btn-sm">Cancel</button>
            </div>
        </form>
    );
};

const PlanCard = ({ plan, position, total, busy, onEdit, onToggle, onDelete, onMove }) => (
    <article className={`card flex flex-col ${plan.enabled ? '' : 'opacity-75'}`}>
        <div className="flex items-start justify-between gap-3 p-5 pb-3">
            <div className="min-w-0">
                <h3 className="flex flex-wrap items-center gap-2 text-sm font-medium text-fg">
                    {!plan.isFree && <Crown className="h-4 w-4 text-warning" aria-hidden="true" />}
                    {plan.name}
                    {plan.isFree && <span className="badge badge-outline">Default</span>}
                    {plan.popular && <span className="badge badge-blue"><Star aria-hidden="true" /> Popular</span>}
                    {!plan.enabled && <span className="badge badge-outline"><EyeOff aria-hidden="true" /> Off sale</span>}
                </h3>
                {plan.description && <p className="mt-1 text-[13px] text-fg-muted">{plan.description}</p>}
            </div>
            {!plan.isFree && <Switch on={plan.enabled} onClick={onToggle} disabled={busy} label={`${plan.name} on sale`} />}
        </div>
        <p className="flex items-baseline gap-1 px-5">
            <span className="heading-md tabular">{formatBdt(plan.priceBdt)}</span>
            <span className="text-[13px] text-fg-muted">{periodLabel(plan.durationDays)}</span>
        </p>
        <ul className="mt-3 space-y-1 px-5 text-[13px] text-fg-muted">
            <li>{projectsLabel(plan.maxProjects)}</li>
            <li>{membersLabel(plan.maxMembers)}</li>
            <li className={plan.features.customFormats ? '' : 'text-fg-subtle line-through'}>Custom FCR formats</li>
            <li className={plan.features.companyDetails ? '' : 'text-fg-subtle line-through'}>Company details</li>
        </ul>
        <div className="mt-4 grid grid-cols-2 gap-px border-t border-border bg-border text-[12px]">
            <p className="bg-surface px-5 py-2.5">
                <span className="flex items-center gap-1 text-fg-subtle"><Users className="h-3.5 w-3.5" aria-hidden="true" /> On this plan</span>
                <span className="tabular text-sm font-medium text-fg">{plan.users}</span>
            </p>
            <p className="bg-surface px-5 py-2.5">
                <span className="text-fg-subtle">Earned</span>
                <span className="tabular block text-sm font-medium text-fg">{formatBdt(plan.revenue)}</span>
            </p>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-border px-5 py-3">
            <p className="text-[12px] text-fg-subtle">{plan.updatedBy ? `Changed ${timeAgo(plan.updatedAt)} by ${plan.updatedBy}` : 'Built-in'}</p>
            <div className="flex items-center gap-1">
                <span className="mr-1 flex items-center" role="group" aria-label={`Position of ${plan.name}`}>
                    <button type="button" onClick={() => onMove(-1)} disabled={busy || position === 0} className="btn btn-ghost btn-sm btn-icon" aria-label={`Move ${plan.name} left`} title="Move left">
                        <ChevronLeft />
                    </button>
                    <span className="tabular w-8 text-center text-[12px] text-fg-subtle" aria-hidden="true">{position + 1}/{total}</span>
                    <button type="button" onClick={() => onMove(1)} disabled={busy || position === total - 1} className="btn btn-ghost btn-sm btn-icon" aria-label={`Move ${plan.name} right`} title="Move right">
                        <ChevronRight />
                    </button>
                </span>
                <button type="button" onClick={onEdit} disabled={busy} className="btn btn-ghost btn-sm"><Pencil /> Edit</button>
                {!plan.isFree && (
                    <button type="button" onClick={onDelete} disabled={busy} className="btn btn-ghost btn-sm btn-icon text-danger" aria-label={`Delete ${plan.name}`}>
                        <Trash2 />
                    </button>
                )}
            </div>
        </div>
    </article>
);

const AdminPlans = ({ onChanged }) => {
    const [data, setData] = useState(null);
    const [editing, setEditing] = useState(null); // a draft
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null); // { where: 'form'|'page', text }
    const [saved, setSaved] = useState(null);

    const load = useCallback(async () => {
        try {
            setData(await adminApi.getPlans());
        } catch (err) {
            setError({ where: 'page', text: err.message });
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const afterChange = async (text) => {
        clearBillingConfigCache(); // so the pricing shown to customers is fresh
        setSaved(text);
        await load();
        onChanged?.();
    };

    const save = async () => {
        setSaving(true);
        setError(null);
        setSaved(null);
        try {
            const payload = toPayload(editing);
            if (editing.key === null) await adminApi.createPlan(payload);
            else await adminApi.updatePlan(editing.key, payload);
            const name = editing.name;
            const wasNew = editing.key === null;
            setEditing(null);
            await afterChange(wasNew ? `${name} added.` : `${name} saved. New payments use it now.`);
        } catch (err) {
            setError({ where: 'form', text: err.message });
        } finally {
            setSaving(false);
        }
    };

    const toggle = async (plan) => {
        setSaving(true);
        setError(null);
        setSaved(null);
        try {
            await adminApi.updatePlan(plan.key, { ...toPayload(toDraft(plan)), enabled: !plan.enabled });
            await afterChange(plan.enabled ? `${plan.name} is off sale. Current users keep it.` : `${plan.name} is on sale.`);
        } catch (err) {
            setError({ where: 'page', text: err.message });
        } finally {
            setSaving(false);
        }
    };

    // Swap a plan with its neighbour; customers see the same left-to-right order
    const move = async (index, step) => {
        const keys = data.plans.map((p) => p.key);
        const target = index + step;
        if (target < 0 || target >= keys.length) return;
        [keys[index], keys[target]] = [keys[target], keys[index]];
        setSaving(true);
        setError(null);
        setSaved(null);
        try {
            const res = await adminApi.orderPlans(keys);
            setData((d) => ({ ...d, plans: res.plans }));
            clearBillingConfigCache();
            setSaved(`${data.plans[index].name} moved ${step < 0 ? 'left' : 'right'}. Customers see this order.`);
        } catch (err) {
            setError({ where: 'page', text: err.message });
        } finally {
            setSaving(false);
        }
    };

    const remove = async (plan) => {
        if (!window.confirm(`Delete the ${plan.name} plan? This can’t be undone.`)) return;
        setSaving(true);
        setError(null);
        setSaved(null);
        try {
            await adminApi.deletePlan(plan.key);
            await afterChange(`${plan.name} deleted.`);
        } catch (err) {
            setError({ where: 'page', text: err.message });
        } finally {
            setSaving(false);
        }
    };

    if (!data) {
        return (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-fg-muted">
                {error ? <><AlertCircle className="h-4 w-4" /> {error.text}</> : <><Loader className="h-4 w-4 animate-spin" /> Loading…</>}
            </div>
        );
    }

    const atLimit = data.plans.length >= data.maxPlans;

    return (
        <div className="animate-in space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="copy max-w-xl">
                    Plans decide the price, how long a payment lasts and what a customer can do. Use the arrows to set the order
                    customers see, left to right, on the home page and in Billing.
                </p>
                <button type="button" onClick={() => { setEditing(blankPlan()); setError(null); setSaved(null); }} disabled={saving || atLimit || editing !== null} className="btn btn-primary btn-sm">
                    <Plus /> Add plan
                </button>
            </div>

            {saved && <div className="note note-success" role="status"><Check aria-hidden="true" /><span>{saved}</span></div>}
            {error?.where === 'page' && <div className="note note-error" role="alert"><AlertCircle aria-hidden="true" /><span>{error.text}</span></div>}

            {editing && (
                <PlanForm draft={editing} setDraft={setEditing} onSave={save} onCancel={() => { setEditing(null); setError(null); }} saving={saving} error={error?.where === 'form' ? error.text : null} />
            )}

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {data.plans.map((p, i) => (
                    <PlanCard
                        key={p.key}
                        plan={p}
                        position={i}
                        total={data.plans.length}
                        onMove={(step) => move(i, step)}
                        busy={saving}
                        onEdit={() => { setEditing(toDraft(p)); setError(null); setSaved(null); }}
                        onToggle={() => toggle(p)}
                        onDelete={() => remove(p)}
                    />
                ))}
            </div>
        </div>
    );
};

export default AdminPlans;
