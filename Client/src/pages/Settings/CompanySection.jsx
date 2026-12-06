// src/pages/Settings/CompanySection.jsx - the team's company details: name, logo, address, contacts,
// and export registrations (ERC, BIN, TIN). Shown on project prints and Word exports.
import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, Building2, Check, ImageUp, Loader, Lock, Save, X } from 'lucide-react';
import { organizationsApi } from '../../utils/api';
import { IMAGE_TYPES, checkImageFile, shrinkImageToDataUrl } from '../../utils/imageResize';

const LOGO_BOX = { width: 480, height: 160, maxLength: 190000 };

const FIELDS = {
    legalName: { label: 'Company name', placeholder: 'e.g. Demco Ceramics Ltd.', max: 120, autoComplete: 'organization' },
    contactPerson: { label: 'Contact person', placeholder: 'Name of the person to contact', max: 80, autoComplete: 'name' },
    phone: { label: 'Phone', placeholder: '+880 1XXX-XXXXXX', max: 40, autoComplete: 'tel', inputMode: 'tel' },
    email: { label: 'Email', placeholder: 'export@company.com', max: 120, autoComplete: 'email', type: 'email' },
    website: { label: 'Website', placeholder: 'company.com', max: 200, autoComplete: 'url' },
    ercNumber: { label: 'ERC number', placeholder: 'Export Registration Certificate', max: 40, mono: true },
    binNumber: { label: 'BIN (VAT)', placeholder: 'Business Identification Number', max: 40, mono: true },
    tinNumber: { label: 'TIN', placeholder: 'Taxpayer Identification Number', max: 40, mono: true },
};

const EMPTY = { legalName: '', address: '', phone: '', email: '', website: '', contactPerson: '', ercNumber: '', binNumber: '', tinNumber: '', logo: '' };
const KEYS = Object.keys(EMPTY);

const fmtWhen = (t) => (t ? new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

const CompanySection = ({ organization, refreshProfile }) => {
    const saved = useMemo(() => ({ ...EMPTY, ...(organization?.company || {}) }), [organization?.company]);
    const [form, setForm] = useState(saved);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);
    const [logoError, setLogoError] = useState(null);
    const fileRef = useRef(null);

    const canEdit = organization?.isOwner !== false;
    const changed = KEYS.some((k) => (form[k] || '') !== (saved[k] || ''));
    const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

    const pickLogo = async (file) => {
        if (!file) return;
        const problem = checkImageFile(file);
        setLogoError(problem);
        if (problem) return;
        try {
            const logo = await shrinkImageToDataUrl(file, LOGO_BOX);
            setForm((f) => ({ ...f, logo }));
        } catch (err) {
            setLogoError(err.message);
        }
    };

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        setMessage(null);
        try {
            const { company } = await organizationsApi.saveCompany(Object.fromEntries(KEYS.map((k) => [k, form[k] || ''])));
            setForm({ ...EMPTY, ...company });
            await refreshProfile();
            setMessage({ type: 'success', text: 'Company details saved.' });
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setSaving(false);
        }
    };

    const field = (key) => {
        const f = FIELDS[key];
        return (
            <div key={key}>
                <label htmlFor={`co-${key}`} className="field-label">{f.label}</label>
                <input
                    id={`co-${key}`}
                    type={f.type || 'text'}
                    value={form[key]}
                    onChange={set(key)}
                    placeholder={f.placeholder}
                    maxLength={f.max}
                    autoComplete={f.autoComplete || 'off'}
                    inputMode={f.inputMode}
                    disabled={!canEdit}
                    className={`input ${f.mono ? 'font-mono' : ''}`}
                />
            </div>
        );
    };

    return (
        <form onSubmit={save} className="card animate-in" aria-labelledby="company-title">
            <div className="card-header">
                <h2 id="company-title" className="heading-sm">Company details</h2>
                <p className="copy mt-1">
                    Your team shares these. They show at the top of printed projects and Word exports.
                    {saved.updatedAt && ` Saved ${fmtWhen(saved.updatedAt)}${saved.updatedBy ? ` by ${saved.updatedBy}` : ''}.`}
                </p>
            </div>

            <div className="space-y-6 p-5">
                {!canEdit && (
                    <div className="note">
                        <Lock aria-hidden="true" />
                        <span>Only the team owner can change the company details.</span>
                    </div>
                )}
                {message && (
                    <div className={`note ${message.type === 'success' ? 'note-success' : 'note-error'}`} role={message.type === 'success' ? 'status' : 'alert'}>
                        {message.type === 'success' ? <Check aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}
                        <span>{message.text}</span>
                    </div>
                )}

                {/* Logo */}
                <div>
                    <p className="field-label">Logo</p>
                    <div className="flex flex-wrap items-center gap-4">
                        <div className="flex h-20 w-60 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-2">
                            {form.logo ? (
                                <img src={form.logo} alt="Company logo" className="h-full w-full object-contain" />
                            ) : (
                                <Building2 className="h-6 w-6 text-neutral-400" aria-hidden="true" />
                            )}
                        </div>
                        {canEdit && (
                            <div className="flex flex-wrap gap-2">
                                <input
                                    ref={fileRef}
                                    type="file"
                                    accept={IMAGE_TYPES.join(',')}
                                    className="sr-only"
                                    tabIndex={-1}
                                    aria-hidden="true"
                                    onChange={(e) => {
                                        pickLogo(e.target.files?.[0]);
                                        e.target.value = '';
                                    }}
                                />
                                <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-secondary btn-sm">
                                    <ImageUp /> {form.logo ? 'Change logo' : 'Upload logo'}
                                </button>
                                {form.logo && (
                                    <button type="button" onClick={() => setForm((f) => ({ ...f, logo: '' }))} className="btn btn-ghost btn-sm">
                                        <X /> Remove
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                    <p className="mt-1 text-[12px] text-fg-subtle">PNG, JPEG or WebP. A wide logo on a plain background looks best.</p>
                    {logoError && (
                        <p className="mt-1 flex items-center gap-1 text-[12px] text-danger" role="alert">
                            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" /> {logoError}
                        </p>
                    )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    {field('legalName')}
                    {field('contactPerson')}
                </div>

                <div>
                    <label htmlFor="co-address" className="field-label">Address</label>
                    <textarea
                        id="co-address"
                        value={form.address}
                        onChange={set('address')}
                        rows={3}
                        maxLength={300}
                        autoComplete="street-address"
                        placeholder={'House, road, area\nCity, postcode\nCountry'}
                        disabled={!canEdit}
                        className="input"
                    />
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                    {field('phone')}
                    {field('email')}
                    {field('website')}
                </div>

                <div>
                    <p className="mb-3 text-sm font-medium text-fg">Export registrations</p>
                    <div className="grid gap-4 sm:grid-cols-3">
                        {field('ercNumber')}
                        {field('binNumber')}
                        {field('tinNumber')}
                    </div>
                </div>
            </div>

            {canEdit && (
                <div className="card-footer flex items-center justify-end gap-2">
                    {changed && !saving && (
                        <button type="button" onClick={() => setForm(saved)} className="btn btn-ghost btn-sm">Undo changes</button>
                    )}
                    <button type="submit" disabled={saving || !changed} className="btn btn-primary btn-sm">
                        {saving ? <Loader className="animate-spin" /> : <Save />}
                        {saving ? 'Saving…' : 'Save company details'}
                    </button>
                </div>
            )}
        </form>
    );
};

export default CompanySection;
