// src/hooks/usePorcelainTexts.js - the wording of the three porcelain lines (Normal / Recycled / Mixed)
//
// Layers, lowest first: built-in lines -> site default (set by an admin) -> the user's own wording.
// The user's own wording is shared with the team when the plan allows it, otherwise kept in this browser.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { organizationsApi } from '../utils/api';
import {
    PORCELAIN_KINDS, PORCELAIN_TEXTS_KEY, mergePorcelainTexts,
} from '../utils/porcelain';
import useSiteConfig from './useSiteConfig';

const EMPTY = { normal: '', recycled: '', mixed: '' };
const CHANGED = 'fcr-porcelain-texts-changed';

const pick = (raw) => Object.fromEntries(PORCELAIN_KINDS.map((k) => [k, typeof raw?.[k] === 'string' ? raw[k] : '']));

const readLocal = () => {
    try {
        return pick(JSON.parse(localStorage.getItem(PORCELAIN_TEXTS_KEY) || 'null'));
    } catch {
        return { ...EMPTY };
    }
};

const writeLocal = (texts) => {
    try {
        if (PORCELAIN_KINDS.some((k) => texts[k])) localStorage.setItem(PORCELAIN_TEXTS_KEY, JSON.stringify(texts));
        else localStorage.removeItem(PORCELAIN_TEXTS_KEY);
    } catch {
        /* private mode: nothing to keep */
    }
    window.dispatchEvent(new Event(CHANGED));
};

/**
 * @returns {{
 *   texts: { normal: string, recycled: string, mixed: string },       // the wording to use
 *   siteTexts: { normal: string, recycled: string, mixed: string },   // what a blank field falls back to
 *   custom: { normal: string, recycled: string, mixed: string },      // the user's own wording ('' = none)
 *   scope: 'team'|'browser',
 *   save: (custom: object) => Promise<void>,                          // throws with a readable message
 * }}
 */
export default function usePorcelainTexts() {
    const { isAuthenticated, organization, refreshProfile } = useAuth();
    const { site } = useSiteConfig();
    const [local, setLocal] = useState(readLocal);

    useEffect(() => {
        const sync = () => setLocal(readLocal());
        window.addEventListener(CHANGED, sync);
        window.addEventListener('storage', sync);
        return () => {
            window.removeEventListener(CHANGED, sync);
            window.removeEventListener('storage', sync);
        };
    }, []);

    // A team can share its wording when it has one and its plan includes custom formats
    const scope = isAuthenticated && organization && organization.features?.customFormats ? 'team' : 'browser';
    const teamTexts = organization?.porcelainTexts;
    // Memoised: the PO Processor recomputes its results whenever the wording object changes
    const custom = useMemo(() => (scope === 'team' ? pick(teamTexts) : local), [scope, teamTexts, local]);

    const siteTexts = useMemo(() => mergePorcelainTexts(site?.porcelainTexts), [site]);
    const texts = useMemo(() => mergePorcelainTexts(site?.porcelainTexts, custom), [site, custom]);

    const save = useCallback(async (next) => {
        const clean = pick(next);
        if (scope === 'team') {
            await organizationsApi.savePorcelainTexts(clean);
            await refreshProfile();
        } else {
            writeLocal(clean);
        }
    }, [scope, refreshProfile]);

    return { texts, siteTexts, custom, scope, save };
}
