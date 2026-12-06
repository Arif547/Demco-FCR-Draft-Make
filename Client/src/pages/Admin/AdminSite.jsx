// src/pages/Admin/AdminSite.jsx - site-wide controls: open or close new sign-ups, and an announcement banner for every page
import React, { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, Check, Info, Loader, Save, UserPlus } from 'lucide-react';
import { adminApi } from '../../utils/api';
import { clearSiteConfigCache } from '../../hooks/useSiteConfig';
import { Switch } from './BillingSetup';
import PorcelainTextsEditor from '../../components/porcelain/PorcelainTextsEditor';
import { DEFAULT_PORCELAIN_TEXTS } from '../../utils/porcelain';
import { timeAgo } from './adminFormat';

const MAX_TEXT = 300;
const TONES = [['info', 'Information'], ['warning', 'Warning']];

const AdminSite = ({ onChanged }) => {
    const [saved, setSaved] = useState(null); // what the server has
    const [draft, setDraft] = useState(null); // what the form shows
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState(null);

    useEffect(() => {
        adminApi
            .getSite()
            .then((s) => {
                setSaved(s);
                setDraft({ signupsOpen: s.signupsOpen, announcement: { ...s.announcement } });
            })
            .catch((err) => setMessage({ type: 'error', text: err.message }));
    }, []);

    if (!draft) {
        return (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-fg-muted">
                {message ? <><AlertCircle className="h-4 w-4" /> {message.text}</> : <><Loader className="h-4 w-4 animate-spin" /> Loading…</>}
            </div>
        );
    }

    const a = draft.announcement;
    const setAnnouncement = (patch) => setDraft((d) => ({ ...d, announcement: { ...d.announcement, ...patch } }));
    const changed = draft.signupsOpen !== saved.signupsOpen
        || a.enabled !== saved.announcement.enabled
        || a.text !== saved.announcement.text
        || a.tone !== saved.announcement.tone;

    const save = async (e) => {
        e.preventDefault();
        setSaving(true);
        setMessage(null);
        try {
            const { site } = await adminApi.saveSite(draft);
            setSaved(site);
            setDraft({ signupsOpen: site.signupsOpen, announcement: { ...site.announcement } });
            clearSiteConfigCache(); // so this tab shows the banner now
            setMessage({ type: 'success', text: 'Saved. Visitors see the changes within a few seconds.' });
            onChanged?.();
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setSaving(false);
        }
    };

    const PreviewIcon = a.tone === 'warning' ? AlertTriangle : Info;

    // Saved on its own, and the sign-up/banner values stay as the server has them
    const savePorcelain = async (porcelainTexts) => {
        const { site } = await adminApi.saveSite({ signupsOpen: saved.signupsOpen, announcement: saved.announcement, porcelainTexts });
        setSaved((s) => ({ ...s, porcelainTexts: site.porcelainTexts, updatedAt: site.updatedAt, updatedBy: site.updatedBy }));
        clearSiteConfigCache();
        onChanged?.();
    };

    return (
        <div className="animate-in space-y-6">
        <form onSubmit={save} className="space-y-6">
            {message && (
                <div className={`note ${message.type === 'success' ? 'note-success' : 'note-error'}`} role={message.type === 'success' ? 'status' : 'alert'}>
                    {message.type === 'success' ? <Check aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}
                    <span>{message.text}</span>
                </div>
            )}

            <section className="card" aria-labelledby="signups-title">
                <div className="card-header">
                    <h2 id="signups-title" className="heading-sm">New sign-ups</h2>
                    <p className="copy mt-1">Close sign-ups to stop new accounts, for example while you check payments. People who already have an account, and admins, can still log in.</p>
                </div>
                <div className="flex items-center justify-between gap-4 p-5">
                    <div className="flex items-center gap-3">
                        <UserPlus className="h-5 w-5 text-fg-subtle" aria-hidden="true" />
                        <div>
                            <p className="text-sm font-medium">{draft.signupsOpen ? 'Sign-ups are open' : 'Sign-ups are closed'}</p>
                            <p className="text-[12px] text-fg-subtle">
                                {draft.signupsOpen ? 'Anyone can create an account.' : 'The sign-up page tells visitors to come back later.'}
                            </p>
                        </div>
                    </div>
                    <Switch on={draft.signupsOpen} onClick={() => setDraft((d) => ({ ...d, signupsOpen: !d.signupsOpen }))} label="New sign-ups open" />
                </div>
            </section>

            <section className="card" aria-labelledby="banner-title">
                <div className="card-header">
                    <h2 id="banner-title" className="heading-sm">Announcement banner</h2>
                    <p className="copy mt-1">A message at the top of every page, for things like planned downtime or a new plan. Visitors can close it.</p>
                </div>
                <div className="space-y-4 p-5">
                    <div className="flex items-center justify-between gap-4">
                        <p className="text-sm font-medium">{a.enabled ? 'Showing' : 'Hidden'}</p>
                        <Switch on={a.enabled} onClick={() => setAnnouncement({ enabled: !a.enabled })} label="Show the announcement" />
                    </div>
                    <div>
                        <label htmlFor="ann-text" className="field-label">Message</label>
                        <textarea
                            id="ann-text"
                            value={a.text}
                            onChange={(e) => setAnnouncement({ text: e.target.value })}
                            rows={3}
                            maxLength={MAX_TEXT}
                            placeholder="e.g. We’ll be down for maintenance on Friday from 2 to 3 am."
                            className="input"
                        />
                        <p className="tabular mt-1 text-right text-[12px] text-fg-subtle">{a.text.length}/{MAX_TEXT}</p>
                    </div>
                    <div>
                        <p className="field-label">Style</p>
                        <div className="segmented" role="group" aria-label="Banner style">
                            {TONES.map(([id, label]) => (
                                <button key={id} type="button" aria-pressed={a.tone === id} onClick={() => setAnnouncement({ tone: id })}>{label}</button>
                            ))}
                        </div>
                    </div>
                    <div>
                        <p className="field-label">Preview</p>
                        <div className={`overflow-hidden rounded-md border ${a.tone === 'warning' ? 'border-warning/40 bg-warning-soft text-warning' : 'border-border bg-bg-subtle text-fg'} ${a.enabled ? '' : 'opacity-50'}`}>
                            <div className="flex items-start gap-3 px-4 py-2.5 text-[13px]">
                                <PreviewIcon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                <p className="whitespace-pre-line">{a.text || 'Your message shows here.'}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12px] text-fg-subtle">
                    {saved.updatedAt ? `Last saved ${timeAgo(saved.updatedAt)}${saved.updatedBy ? ` by ${saved.updatedBy}` : ''}.` : 'Nothing saved yet: sign-ups are open and there is no banner.'}
                </p>
                <button type="submit" disabled={saving || !changed} className="btn btn-primary btn-sm">
                    {saving ? <Loader className="animate-spin" /> : <Save />} {saving ? 'Saving…' : 'Save site controls'}
                </button>
            </div>
        </form>

        <section className="card" aria-labelledby="porcelain-title">
            <div className="card-header">
                <h2 id="porcelain-title" className="heading-sm">Default porcelain lines</h2>
                <p className="copy mt-1">
                    The text printed for Normal, Recycled and Mixed invoices in PO Processor and in FCR Draft’s {'{{porcelain}}'} line.
                    This is the default for everyone; a team can still write its own wording in PO Processor or Settings.
                    Leave a box empty for the built-in line.
                </p>
            </div>
            <div className="p-5">
                <PorcelainTextsEditor
                    key={JSON.stringify(saved.porcelainTexts)}
                    initial={saved.porcelainTexts || { normal: '', recycled: '', mixed: '' }}
                    fallbacks={DEFAULT_PORCELAIN_TEXTS}
                    fallbackName="built-in line"
                    saveLabel="Save default lines"
                    onSave={savePorcelain}
                />
            </div>
        </section>
        </div>
    );
};

export default AdminSite;
