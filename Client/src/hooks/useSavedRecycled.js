// src/hooks/useSavedRecycled.js - the recycled PO list for FCR Draft's porcelain line
import { useEffect, useState } from 'react';
import { RECYCLED_STORAGE_KEY, readSavedRecycled } from '../utils/porcelain';
import { useAuth } from '../context/AuthContext';
import { syncTeamRecycled } from './useTeamRecycled';

/**
 * Logged in: the team's list from the server (also copied to this browser).
 * Otherwise, or while the server can't be reached: the copy saved in this browser.
 * Refreshes when the list changes in another tab and when you come back to the page.
 * @returns {Set<string>} upper-cased PO numbers
 */
export default function useSavedRecycled() {
    const { isAuthenticated } = useAuth();
    const [list, setList] = useState(readSavedRecycled);

    useEffect(() => {
        let cancelled = false;
        const fromTeam = async () => {
            if (!isAuthenticated) return;
            try {
                const data = await syncTeamRecycled();
                if (!cancelled) setList(new Set(data.list.map((po) => po.toUpperCase())));
            } catch {
                /* offline: keep the copy in this browser */
            }
        };
        const refresh = () => {
            setList(readSavedRecycled());
            fromTeam();
        };
        const onStorage = (e) => e.key === RECYCLED_STORAGE_KEY && setList(readSavedRecycled());

        fromTeam();
        window.addEventListener('storage', onStorage);
        window.addEventListener('focus', refresh);
        return () => {
            cancelled = true;
            window.removeEventListener('storage', onStorage);
            window.removeEventListener('focus', refresh);
        };
    }, [isAuthenticated]);

    return list;
}
