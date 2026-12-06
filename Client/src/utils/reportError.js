// src/utils/reportError.js - tell the server when a page crashes, so an admin can see it (Admin → Activity → Errors).
// Quiet by design: at most a few reports per page load, never throws, and does nothing while developing locally.
import { getIdToken } from '../config/firebase';

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
const MAX_PER_LOAD = 5;
// Browser noise that is not a bug in this app
const IGNORE = [/ResizeObserver loop/i, /^Script error\.?$/i, /Loading chunk .* failed/i];

const seen = new Set();

/** @param {unknown} error - an Error, an event reason, or a message */
export function reportError(error) {
    try {
        if (import.meta.env.DEV || seen.size >= MAX_PER_LOAD) return;
        const message = String(error?.message ?? error ?? 'Unknown error').slice(0, 500);
        if (IGNORE.some((rx) => rx.test(message)) || seen.has(message)) return;
        seen.add(message);
        const stack = typeof error?.stack === 'string' ? error.stack.slice(0, 4000) : '';
        const page = window.location.pathname;

        (async () => {
            const token = await getIdToken().catch(() => null);
            await fetch(`${API_BASE}/errors`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                body: JSON.stringify({ message, stack, page }),
                keepalive: true,
            });
        })().catch(() => {});
    } catch {
        /* reporting must never cause another error */
    }
}

/** Report errors nobody caught (call once, at start-up) */
export function installErrorReporting() {
    window.addEventListener('error', (e) => reportError(e.error || e.message));
    window.addEventListener('unhandledrejection', (e) => reportError(e.reason));
}
