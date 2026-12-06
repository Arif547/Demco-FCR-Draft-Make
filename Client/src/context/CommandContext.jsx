// src/context/CommandContext.jsx - ⌘K command menu + keyboard shortcut help, shared app-wide
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CommandContext } from './commands';

export const CommandProvider = ({ children }) => {
    const [menuOpen, setMenuOpen] = useState(false);
    const [helpOpen, setHelpOpen] = useState(false);
    // Pages register "sources" of commands; read lazily so they always see fresh state
    const sources = useRef(new Set());
    const [, setVersion] = useState(0);

    const register = useCallback((source) => {
        sources.current.add(source);
        setVersion((v) => v + 1);
        return () => {
            sources.current.delete(source);
            setVersion((v) => v + 1);
        };
    }, []);

    const getPageCommands = useCallback(() => [...sources.current].flatMap((s) => s.get() || []), []);

    // ⌘K / Ctrl+K anywhere toggles the menu; "?" (outside text fields) opens the shortcut list
    useEffect(() => {
        const onKeyDown = (e) => {
            if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setHelpOpen(false);
                setMenuOpen((open) => !open);
                return;
            }
            const t = e.target;
            const typing = t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
            const isQuestion = e.key === '?' || (e.code === 'Slash' && e.shiftKey);
            if (isQuestion && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
                e.preventDefault();
                setMenuOpen(false);
                setHelpOpen(true);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const value = useMemo(
        () => ({
            menuOpen,
            openMenu: () => setMenuOpen(true),
            closeMenu: () => setMenuOpen(false),
            helpOpen,
            openHelp: () => setHelpOpen(true),
            closeHelp: () => setHelpOpen(false),
            register,
            getPageCommands,
        }),
        [menuOpen, helpOpen, register, getPageCommands]
    );

    return <CommandContext.Provider value={value}>{children}</CommandContext.Provider>;
};
