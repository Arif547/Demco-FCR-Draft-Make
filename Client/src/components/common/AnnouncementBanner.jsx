// src/components/common/AnnouncementBanner.jsx - the message an admin set in /admin → Site, shown above every page.
// A visitor can close it; it comes back when the text changes.
import React, { useState } from 'react';
import { AlertTriangle, Info, X } from 'lucide-react';
import useSiteConfig from '../../hooks/useSiteConfig';

const dismissedKey = 'announcement:dismissed';

const readDismissed = () => {
    try {
        return sessionStorage.getItem(dismissedKey);
    } catch {
        return null;
    }
};

const AnnouncementBanner = () => {
    const { site } = useSiteConfig();
    const [dismissed, setDismissed] = useState(readDismissed);
    const a = site?.announcement;
    if (!a?.enabled || !a.text || dismissed === a.text) return null;

    const warning = a.tone === 'warning';
    const Icon = warning ? AlertTriangle : Info;
    const close = () => {
        setDismissed(a.text);
        try {
            sessionStorage.setItem(dismissedKey, a.text);
        } catch {
            /* private mode: it just comes back next visit */
        }
    };

    return (
        <div role="status" className={`border-b ${warning ? 'border-warning/40 bg-warning-soft text-warning' : 'border-border bg-bg-subtle text-fg'}`}>
            <div className="container-page flex items-start gap-3 py-2.5 text-[13px]">
                <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="min-w-0 flex-1 whitespace-pre-line">{a.text}</p>
                <button type="button" onClick={close} className="shrink-0 rounded p-0.5 opacity-70 transition-opacity hover:opacity-100" aria-label="Close announcement">
                    <X className="h-4 w-4" />
                </button>
            </div>
        </div>
    );
};

export default AnnouncementBanner;
