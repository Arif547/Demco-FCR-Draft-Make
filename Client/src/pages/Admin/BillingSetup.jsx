// src/pages/Admin/BillingSetup.jsx - the ways customers can pay
// (bKash, Nagad, Rocket, Upay, bank transfer, custom), edited by an admin
import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, ChevronDown, Loader, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { adminApi } from '../../utils/api';
import { clearBillingConfigCache } from '../../hooks/useBillingConfig';
import MethodBadge from '../../components/billing/MethodBadge';
import LogoPicker from '../../components/billing/LogoPicker';
import {
    ACCOUNT_TYPES, METHOD_TYPES, blankMethod, isWallet, methodName, methodSummary, walletAction,
} from '../../utils/paymentMethods';
import { timeAgo } from './adminFormat';

const MAX_METHODS = 10;
const ADD_ORDER = ['bkash', 'nagad', 'rocket', 'upay', 'bank', 'custom'];

export const Field = ({ id, label, hint, children }) => (
    <div>
        <label htmlFor={id} className="field-label">{label}</label>
        {children}
        {hint && <p className="mt-1 text-[12px] text-fg-subtle">{hint}</p>}
    </div>
);

export const Switch = ({ on, onClick, disabled, label }) => (
    <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        title={on ? 'On' : 'Off'}
        onClick={onClick}
        disabled={disabled}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors disabled:opacity-50 ${on ? 'bg-success' : 'bg-border-strong'}`}
    >
        <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-[18px]' : 'translate-x-[2px]'}`} />
    </button>
);

/** The form for one method; which fields show depends on its type */
const MethodForm = ({ draft, setDraft, onSave, onCancel, saving, error, isNew }) => {
    const set = (key) => (e) => setDraft((d) => ({ ...d, [key]: e.target.value }));
    const id = (key) => `pm-${key}`;
    const typeName = METHOD_TYPES[draft.type].name;

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                onSave();
            }}
            className="space-y-4 border-t border-border bg-bg-subtle p-5"
        >
            <p className="flex items-center gap-2 text-sm font-medium">
                <MethodBadge type={draft.type} logo={draft.logo} size="sm" /> {isNew ? `Add ${typeName}` : `Edit ${methodName(draft)}`}
            </p>

            <LogoPicker
                type={draft.type}
                logo={draft.logo}
                name={methodName(draft)}
                onChange={(logo) => setDraft((d) => ({ ...d, logo }))}
            />

            {isWallet(draft.type) && (
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id={id('number')} label={`${typeName} number`} hint={draft.type === 'rocket' ? '11 or 12 digits.' : null}>
                        <input
                            id={id('number')}
                            value={draft.number}
                            onChange={set('number')}
                            inputMode="tel"
                            autoComplete="off"
                            placeholder={draft.type === 'rocket' ? '01XXXXXXXXXX' : '01XXXXXXXXX'}
                            maxLength={18}
                            required
                            autoFocus
                            className="input font-mono"
                        />
                    </Field>
                    <Field id={id('type')} label="Account type" hint={`Customers use ${walletAction(draft.type, draft.accountType)} in the ${typeName} app.`}>
                        <select id={id('type')} value={draft.accountType} onChange={set('accountType')} className="input">
                            {ACCOUNT_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                        </select>
                    </Field>
                </div>
            )}

            {draft.type === 'bank' && (
                <div className="grid gap-4 sm:grid-cols-2">
                    <Field id={id('bank')} label="Bank name">
                        <input id={id('bank')} value={draft.bankName} onChange={set('bankName')} placeholder="e.g. Dutch-Bangla Bank" maxLength={80} required autoFocus className="input" />
                    </Field>
                    <Field id={id('acname')} label="Account name">
                        <input id={id('acname')} value={draft.accountName} onChange={set('accountName')} maxLength={80} required className="input" />
                    </Field>
                    <Field id={id('acno')} label="Account number">
                        <input id={id('acno')} value={draft.accountNumber} onChange={set('accountNumber')} maxLength={40} required autoComplete="off" className="input font-mono" />
                    </Field>
                    <Field id={id('branch')} label="Branch (optional)">
                        <input id={id('branch')} value={draft.branch} onChange={set('branch')} maxLength={80} className="input" />
                    </Field>
                    <Field id={id('routing')} label="Routing number (optional)">
                        <input id={id('routing')} value={draft.routingNumber} onChange={set('routingNumber')} inputMode="numeric" maxLength={20} className="input font-mono" />
                    </Field>
                </div>
            )}

            {draft.type === 'custom' && (
                <Field id={id('details')} label="How to pay" hint="Shown to customers as you write it, line breaks included.">
                    <textarea
                        id={id('details')}
                        value={draft.details}
                        onChange={set('details')}
                        rows={4}
                        maxLength={500}
                        required
                        placeholder={'e.g. Pay by Visa/Mastercard at our office,\nor send by SureCash to 01XXXXXXXXX.'}
                        className="input"
                    />
                </Field>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
                <Field
                    id={id('label')}
                    label={draft.type === 'custom' ? 'Name customers see' : 'Name customers see (optional)'}
                    hint={draft.type === 'custom' ? null : `Leave empty to show “${typeName}”.`}
                >
                    <input
                        id={id('label')}
                        value={draft.label}
                        onChange={set('label')}
                        maxLength={40}
                        required={draft.type === 'custom'}
                        autoFocus={draft.type === 'custom'}
                        placeholder={draft.type === 'custom' ? 'e.g. Card payment' : typeName}
                        className="input"
                    />
                </Field>
                {draft.type !== 'custom' && (
                    <Field id={id('note')} label="Extra note (optional)" hint="One line under the details, e.g. “Write your email as the reference.”">
                        <input id={id('note')} value={draft.note} onChange={set('note')} maxLength={200} className="input" />
                    </Field>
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
                    {saving ? 'Saving…' : isNew ? 'Add method' : 'Save'}
                </button>
                <button type="button" onClick={onCancel} disabled={saving} className="btn btn-ghost btn-sm">Cancel</button>
            </div>
        </form>
    );
};

/** "Add payment method ▾" with one entry per type */
const AddMenu = ({ onPick, disabled }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
        const onKey = (e) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return (
        <div className="relative inline-block" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                disabled={disabled}
                aria-expanded={open}
                aria-haspopup="menu"
                className="btn btn-secondary btn-sm"
            >
                <Plus /> Add payment method <ChevronDown className="text-fg-subtle" />
            </button>
            {open && (
                <div role="menu" className="menu-panel animate-in absolute bottom-full left-0 z-50 mb-2 w-56">
                    {ADD_ORDER.map((type) => (
                        <button
                            key={type}
                            type="button"
                            role="menuitem"
                            className="menu-item"
                            onClick={() => {
                                setOpen(false);
                                onPick(type);
                            }}
                        >
                            <MethodBadge type={type} size="sm" /> {METHOD_TYPES[type].name}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

/**
 * @param {{ billing: object, onChange: (billing: object) => void }} props
 */
const BillingSetup = ({ billing, onChange }) => {
    const [editing, setEditing] = useState(null); // { index: number|null (null = new), draft }
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null); // { where: 'method'|'list', text }
    const [saved, setSaved] = useState(null);

    const methods = billing.methods || [];
    const enabledCount = methods.filter((m) => m.enabled).length;
    const fromAdmin = billing.source === 'admin';
    const busy = saving || editing !== null;

    const persist = async (next, where, savedText) => {
        setSaving(true);
        setError(null);
        setSaved(null);
        try {
            const { billing: result } = await adminApi.saveBilling({
                methods: next.methods ?? methods,
            });
            clearBillingConfigCache();
            onChange(result);
            setEditing(null);
            setSaved(savedText);
        } catch (err) {
            setError({ where, text: err.message });
        } finally {
            setSaving(false);
        }
    };

    const saveMethod = () => {
        const { index, draft } = editing;
        const next = index === null ? [...methods, draft] : methods.map((m, i) => (i === index ? draft : m));
        persist({ methods: next }, 'method', index === null ? `${methodName(draft)} added.` : `${methodName(draft)} saved.`);
    };

    const toggle = (index) => {
        const m = methods[index];
        persist(
            { methods: methods.map((x, i) => (i === index ? { ...x, enabled: !x.enabled } : x)) },
            'list',
            `${methodName(m)} is ${m.enabled ? 'off: customers won’t see it' : 'on'}.`
        );
    };

    const remove = (index) => {
        const m = methods[index];
        if (!window.confirm(`Delete ${methodName(m)} (${methodSummary(m)})?`)) return;
        persist({ methods: methods.filter((_, i) => i !== index) }, 'list', `${methodName(m)} deleted.`);
    };

    const resetToEnv = async () => {
        if (!window.confirm('Forget the methods saved here and use the server’s .env file again?')) return;
        setSaving(true);
        setError(null);
        try {
            const { billing: result } = await adminApi.resetBilling();
            clearBillingConfigCache();
            onChange(result);
            setSaved('Using the server’s .env values.');
        } catch (err) {
            setError({ where: 'list', text: err.message });
        } finally {
            setSaving(false);
        }
    };

    const setDraft = (fn) => setEditing((e) => ({ ...e, draft: fn(e.draft) }));
    const formProps = {
        setDraft,
        onSave: saveMethod,
        onCancel: () => {
            setEditing(null);
            setError(null);
        },
        saving,
        error: error?.where === 'method' ? error.text : null,
    };

    return (
        <section className="card" aria-labelledby="payments-setup-title">
            <div className="card-header flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 id="payments-setup-title" className="heading-sm">Payments</h2>
                    <p className="copy mt-1">
                        The ways customers can pay, shown on Settings → Billing. Prices are set on the plans.{' '}
                        {fromAdmin
                            ? `Saved ${timeAgo(billing.updatedAt)}${billing.updatedBy ? ` by ${billing.updatedBy}` : ''}.`
                            : 'From the server’s .env file until you change something here.'}
                    </p>
                </div>
                {fromAdmin && (
                    <button type="button" onClick={resetToEnv} disabled={busy} className="btn btn-ghost btn-sm">
                        <RotateCcw /> Use .env values
                    </button>
                )}
            </div>

            {saved && (
                <div className="px-5 pt-4">
                    <div className="note note-success" role="status">
                        <Check aria-hidden="true" />
                        <span>{saved}</span>
                    </div>
                </div>
            )}
            {error?.where === 'list' && (
                <div className="px-5 pt-4">
                    <div className="note note-error" role="alert">
                        <AlertCircle aria-hidden="true" />
                        <span>{error.text}</span>
                    </div>
                </div>
            )}

            {/* Methods */}
            {enabledCount === 0 && editing?.index !== null && (
                <div className="px-5 pt-4">
                    <div className="note note-warning" role="status">
                        <AlertCircle aria-hidden="true" />
                        <span>
                            {methods.length === 0
                                ? 'No payment methods yet, so customers can’t pay. Add one below.'
                                : 'Every method is off, so customers can’t pay. Turn one on.'}
                        </span>
                    </div>
                </div>
            )}

            <ul className="divide-y divide-border">
                {methods.map((m, i) => (
                    <li key={m.id || i}>
                        <div className={`flex items-center gap-3 px-5 py-3 ${m.enabled ? '' : 'opacity-60'}`}>
                            <MethodBadge type={m.type} logo={m.logo} />
                            <div className="min-w-0 flex-1">
                                <p className="flex items-center gap-2 text-sm font-medium">
                                    {methodName(m)}
                                    {!m.enabled && <span className="badge badge-outline text-[11px]">Off</span>}
                                </p>
                                <p className="truncate text-[12px] text-fg-subtle">{methodSummary(m)}</p>
                            </div>
                            <Switch on={m.enabled} onClick={() => toggle(i)} disabled={busy} label={`${methodName(m)} on for customers`} />
                            <button
                                type="button"
                                onClick={() => {
                                    setEditing({ index: i, draft: { ...m } });
                                    setError(null);
                                    setSaved(null);
                                }}
                                disabled={busy}
                                className="btn btn-ghost btn-icon btn-sm"
                                aria-label={`Edit ${methodName(m)}`}
                                title="Edit"
                            >
                                <Pencil />
                            </button>
                            <button
                                type="button"
                                onClick={() => remove(i)}
                                disabled={busy}
                                className="btn btn-ghost btn-icon btn-sm hover:text-danger"
                                aria-label={`Delete ${methodName(m)}`}
                                title="Delete"
                            >
                                <Trash2 />
                            </button>
                        </div>
                        {editing?.index === i && <MethodForm {...formProps} draft={editing.draft} isNew={false} />}
                    </li>
                ))}
            </ul>

            {editing?.index === null && <MethodForm {...formProps} draft={editing.draft} isNew />}

            {editing === null && (
                <div className="card-footer flex flex-wrap items-center justify-between gap-3">
                    <AddMenu
                        disabled={busy || methods.length >= MAX_METHODS}
                        onPick={(type) => {
                            setEditing({ index: null, draft: blankMethod(type) });
                            setError(null);
                            setSaved(null);
                        }}
                    />
                    <p className="text-[12px] text-fg-subtle">
                        {enabledCount} of {methods.length} {methods.length === 1 ? 'method' : 'methods'} on
                    </p>
                </div>
            )}
        </section>
    );
};

export default BillingSetup;
