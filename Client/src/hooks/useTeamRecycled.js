// src/hooks/useTeamRecycled.js - the team's recycled PO list, shared through the server
import { useCallback, useEffect, useState } from 'react';
import { organizationsApi } from '../utils/api';
import { RECYCLED_STORAGE_KEY, parseRecycledList } from '../utils/porcelain';

/** One PO number per line */
export const listToText = (list) => list.join(String.fromCharCode(10));

/** Keep a copy in this browser, so the list still works offline and when logged out */
export const mirrorRecycled = (list) => {
    try {
        if (list.length) localStorage.setItem(RECYCLED_STORAGE_KEY, listToText(list));
        else localStorage.removeItem(RECYCLED_STORAGE_KEY);
    } catch {
        /* private mode: nothing to keep */
    }
};

const readLocal = () => {
    try {
        return parseRecycledList(localStorage.getItem(RECYCLED_STORAGE_KEY));
    } catch {
        return [];
    }
};

/**
 * Load the team list. If the team has none yet but this browser has one saved,
 * share that one, so a list made before sharing existed is not lost.
 * @returns {Promise<{ list: string[], updatedAt: string|null, updatedBy: string|null }>}
 */
export async function syncTeamRecycled() {
    let data = await organizationsApi.getRecycledPOs();
    if (data.list.length === 0) {
        const local = readLocal();
        if (local.length) data = await organizationsApi.saveRecycledPOs(local);
    }
    mirrorRecycled(data.list);
    return data;
}

/**
 * @param {boolean} enabled - only when logged in
 * @returns {{ status: 'off'|'loading'|'ready'|'saving'|'error', list: string[]|null,
 *            updatedAt: string|null, updatedBy: string|null, error: string|null,
 *            save: (list: string[]) => Promise<object|null>, reload: () => Promise<void> }}
 */
export default function useTeamRecycled(enabled) {
    const [state, setState] = useState({
        status: enabled ? 'loading' : 'off', list: null, updatedAt: null, updatedBy: null, error: null,
    });

    const reload = useCallback(async () => {
        setState((s) => ({ ...s, status: 'loading', error: null }));
        try {
            const data = await syncTeamRecycled();
            setState({ status: 'ready', ...data, error: null });
        } catch (err) {
            setState((s) => ({ ...s, status: 'error', error: err.message }));
        }
    }, []);

    useEffect(() => {
        if (enabled) reload();
        else setState({ status: 'off', list: null, updatedAt: null, updatedBy: null, error: null });
    }, [enabled, reload]);

    const save = useCallback(async (list) => {
        setState((s) => ({ ...s, status: 'saving', error: null }));
        try {
            const data = await organizationsApi.saveRecycledPOs(list);
            mirrorRecycled(data.list);
            setState({ status: 'ready', ...data, error: null });
            return data;
        } catch (err) {
            setState((s) => ({ ...s, status: 'error', error: err.message }));
            return null;
        }
    }, []);

    return { ...state, save, reload };
}
