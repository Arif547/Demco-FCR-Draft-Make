// src/hooks/useBillingConfig.js - Pro price and payment methods from the server (cached for the session)
import { useEffect, useState } from 'react';
import { billingApi } from '../utils/api';

let cached = null;
let inflight = null;

/** After an admin changes the settings, so this session shows the new price and number */
export const clearBillingConfigCache = () => {
    cached = null;
    inflight = null;
};

export const formatBdt = (amount) => `৳${new Intl.NumberFormat('en-IN').format(amount)}`;

/** @returns {{ config: { priceBdt, days, enabled, methods } | null, error: string|null }} */
const useBillingConfig = () => {
    const [config, setConfig] = useState(cached);
    const [error, setError] = useState(null);

    useEffect(() => {
        if (cached) return undefined;
        let active = true;
        inflight = inflight || billingApi.getConfig();
        inflight
            .then((c) => {
                cached = c;
                if (active) setConfig(c);
            })
            .catch((err) => {
                inflight = null;
                if (active) setError(err.message);
            });
        return () => {
            active = false;
        };
    }, []);

    return { config, error };
};

export default useBillingConfig;
