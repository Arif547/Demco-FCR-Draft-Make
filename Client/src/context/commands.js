// src/context/commands.js - command menu context object, hooks and platform key label
import { createContext, useContext, useEffect, useRef } from 'react';

export const CommandContext = createContext(null);

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const MOD_KEY = isMac ? '⌘' : 'Ctrl';

export const useCommands = () => {
    const ctx = useContext(CommandContext);
    if (!ctx) throw new Error('useCommands must be used within a CommandProvider');
    return ctx;
};

/**
 * Add page-specific commands to the ⌘K menu while the page is mounted.
 * Each command: { id, label, group?, icon?, shortcut?: string[], keywords?, run }
 */
export const usePageCommands = (commands) => {
    const { register } = useCommands();
    const latest = useRef(commands);
    latest.current = commands;
    useEffect(() => register({ get: () => latest.current }), [register]);
};
