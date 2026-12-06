// src/hooks/useSiteConfig.js - public site switches (announcement banner, sign-ups open) from the server, cached for the session
import { useEffect, useState } from 'react';
import { siteApi } from '../utils/api';

let cached = null;
let inflight = null;

/** After an admin saves the site settings, so this session shows them straight away */
export const clearSiteConfigCache = () => {
    cached = null;
    inflight = null;
};

/** @returns {{ site: { signupsOpen: boolean, announcement: { enabled: boolean, text: string, tone: string } } | null }} */
const useSiteConfig = () => {
    const [site, setSite] = useState(cached);

    useEffect(() => {
        if (cached) return undefined;
        let active = true;
        inflight = inflight || siteApi.get();
        inflight
            .then((s) => {
                cached = s;
                if (active) setSite(s);
            })
            .catch(() => {
                // The site works without these switches: no banner, sign-ups assumed open
                inflight = null;
            });
        return () => {
            active = false;
        };
    }, []);

    return { site };
};

export default useSiteConfig;
