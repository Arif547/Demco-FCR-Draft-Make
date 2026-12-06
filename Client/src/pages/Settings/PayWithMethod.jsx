// src/pages/Settings/PayWithMethod.jsx - choose bKash, Nagad, Rocket, Upay, bank or a custom method,
// see where to send the money, then report the transaction ID
import React, { useState } from 'react';
import { Check, Copy, Info, Loader, Send } from 'lucide-react';
import { formatBdt } from '../../hooks/useBillingConfig';
import MethodBadge from '../../components/billing/MethodBadge';
import { isWallet } from '../../utils/paymentMethods';

export const CopyValue = ({ value, label }) => {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch {
            /* clipboard blocked: the value is visible anyway */
        }
    };
    return (
        <button type="button" onClick={copy} className="btn btn-ghost btn-sm btn-icon" aria-label={`Copy ${label}`} title={`Copy ${label}`}>
            {copied ? <Check className="text-success" /> : <Copy />}
        </button>
    );
};

/** A labelled value in a box, with a copy button when it's something to type or paste */
const Detail = ({ label, value, copy, mono = true }) => (
    <div className="flex items-center justify-between gap-2 px-3 py-2">
        <div className="min-w-0">
            <p className="text-[12px] text-fg-subtle">{label}</p>
            <p className={`break-words text-fg ${mono ? 'tabular font-mono text-[15px]' : 'text-sm font-medium'}`}>{value}</p>
        </div>
        {copy && <CopyValue value={value} label={label} />}
    </div>
);

const Step = ({ n, title, icon, children }) => (
    <li className="flex gap-3">
        <span className="label-mono mt-0.5 w-5 shrink-0">{n}</span>
        <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2 font-medium text-fg">{icon}{title}</p>
            {children}
        </div>
    </li>
);

const boxCls = 'mt-2 divide-y divide-border rounded-md border border-border bg-bg-subtle';

/** Where to send the money, for this method */
const WhereToPay = ({ method }) => {
    const icon = <MethodBadge type={method.type} logo={method.logo} size="sm" />;
    if (isWallet(method.type)) {
        return (
            <Step n="01" icon={icon} title={`Open ${method.name} and choose “${method.action}”`}>
                <div className={boxCls}>
                    <Detail label={`${method.name} number (${method.accountType})`} value={method.number} copy />
                </div>
            </Step>
        );
    }
    if (method.type === 'bank') {
        return (
            <Step n="01" icon={icon} title="Transfer to this bank account">
                <div className={boxCls}>
                    <Detail label="Bank" value={method.bankName} mono={false} />
                    <Detail label="Account name" value={method.accountName} mono={false} copy />
                    <Detail label="Account number" value={method.accountNumber} copy />
                    {method.branch && <Detail label="Branch" value={method.branch} mono={false} />}
                    {method.routingNumber && <Detail label="Routing number" value={method.routingNumber} copy />}
                </div>
            </Step>
        );
    }
    return (
        <Step n="01" icon={icon} title={`Pay with ${method.name}`}>
            <p className="mt-2 whitespace-pre-line rounded-md border border-border bg-bg-subtle px-3 py-2 text-fg-muted">{method.details}</p>
        </Step>
    );
};

/**
 * @param {{ plan: { name: string, priceBdt: number }, config: { methods: object[] }, onSubmit: (data: object) => Promise<boolean> }} props
 *   onSubmit resolves true when the payment was accepted
 */
const PayWithMethod = ({ plan, config, onSubmit }) => {
    const { methods } = config;
    const [methodId, setMethodId] = useState(methods[0].id);
    const [senderNumber, setSenderNumber] = useState('');
    const [trxId, setTrxId] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const method = methods.find((m) => m.id === methodId) || methods[0];
    const wallet = isWallet(method.type);

    const choose = (id) => {
        if (id === method.id) return;
        setMethodId(id);
        setSenderNumber('');
        setTrxId('');
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        const ok = await onSubmit({ methodId: method.id, senderNumber: senderNumber.trim(), trxId: trxId.trim() });
        setSubmitting(false);
        if (ok) {
            setSenderNumber('');
            setTrxId('');
        }
    };

    return (
        <div className="space-y-6">
            {methods.length > 1 && (
                <fieldset>
                    <legend className="field-label">Choose how to pay</legend>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {methods.map((m) => {
                            const active = m.id === method.id;
                            return (
                                <button
                                    key={m.id}
                                    type="button"
                                    onClick={() => choose(m.id)}
                                    aria-pressed={active}
                                    className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors ${
                                        active ? 'border-fg bg-bg-subtle font-medium text-fg' : 'border-border text-fg-muted hover:border-border-strong hover:text-fg'
                                    }`}
                                >
                                    <MethodBadge type={m.type} logo={m.logo} size="sm" />
                                    <span className="min-w-0 flex-1 truncate">{m.name}</span>
                                    {active && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                                </button>
                            );
                        })}
                    </div>
                </fieldset>
            )}

            <div className="grid gap-6 lg:grid-cols-2">
                <ol className="space-y-4 text-sm">
                    <WhereToPay method={method} />
                    <Step n="02" title="Send exactly this amount">
                        <div className={boxCls}>
                            <div className="flex items-center justify-between gap-2 px-3 py-2">
                                <p className="tabular font-mono text-[15px] text-fg">{formatBdt(plan.priceBdt)}</p>
                                <CopyValue value={String(plan.priceBdt)} label="amount" />
                            </div>
                        </div>
                    </Step>
                    <Step
                        n="03"
                        title={
                            wallet
                                ? `Copy the Transaction ID from the ${method.name} message and enter it here`
                                : 'Enter the transaction or reference number you got'
                        }
                    />
                    {method.note && (
                        <li className="flex gap-2 rounded-md border border-border px-3 py-2 text-[13px] text-fg-muted">
                            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>{method.note}</span>
                        </li>
                    )}
                </ol>

                <form onSubmit={handleSubmit} className="space-y-4 self-start rounded-lg border border-border p-4">
                    <div>
                        <label htmlFor="pay-sender" className="field-label">
                            {wallet ? `Your ${method.name} number` : 'Paid from'}
                        </label>
                        <input
                            id="pay-sender"
                            value={senderNumber}
                            onChange={(e) => setSenderNumber(e.target.value)}
                            inputMode={wallet ? 'tel' : 'text'}
                            autoComplete={wallet ? 'tel' : 'off'}
                            placeholder={wallet ? '01XXXXXXXXX' : 'Your name or account number'}
                            maxLength={wallet ? 18 : 80}
                            required
                            className={`input ${wallet ? 'font-mono' : ''}`}
                        />
                        <p className="mt-1 text-[12px] text-fg-subtle">
                            {wallet ? 'The number you paid from.' : 'So we can find your payment: the account name or number you paid from.'}
                        </p>
                    </div>
                    <div>
                        <label htmlFor="pay-trx" className="field-label">
                            {wallet ? 'Transaction ID' : 'Transaction or reference number'}
                        </label>
                        <input
                            id="pay-trx"
                            value={trxId}
                            onChange={(e) => setTrxId(wallet ? e.target.value.toUpperCase().replace(/\s/g, '') : e.target.value.toUpperCase())}
                            autoComplete="off"
                            spellCheck={false}
                            placeholder={method.type === 'bkash' ? 'e.g. 9BG7KX2M1Q' : wallet ? `From the ${method.name} message` : 'e.g. FT2412345678'}
                            maxLength={wallet ? 20 : 40}
                            required
                            className="input font-mono uppercase placeholder:normal-case"
                        />
                    </div>
                    <button type="submit" disabled={submitting || !senderNumber.trim() || !trxId.trim()} className="btn btn-primary w-full">
                        {submitting ? <Loader className="animate-spin" /> : <Send />}
                        {submitting ? 'Submitting…' : `Submit ${method.name} payment`}
                    </button>
                </form>
            </div>
        </div>
    );
};

export default PayWithMethod;
