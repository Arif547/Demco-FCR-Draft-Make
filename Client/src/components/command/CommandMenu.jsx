// src/components/command/CommandMenu.jsx - ⌘K palette: navigation, projects, theme and page actions
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import {
    Search, Home, FileText, FolderOpen, Settings, SlidersHorizontal, Monitor, Sun, Moon,
    Keyboard, CornerDownLeft, Folder, ListChecks,
} from 'lucide-react';
import { useCommands } from '../../context/commands';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { projectsApi } from '../../utils/api';

const GROUP_ORDER = ['This page', 'Go to', 'Projects', 'Theme', 'Help'];

const CommandMenu = () => {
    const { menuOpen, closeMenu, openHelp, getPageCommands } = useCommands();
    const { setTheme } = useTheme();
    const { isAuthenticated } = useAuth();
    const navigate = useNavigate();
    const [query, setQuery] = useState('');
    const [active, setActive] = useState(0);
    const [projects, setProjects] = useState([]);
    const inputRef = useRef(null);
    const listRef = useRef(null);
    const restoreFocus = useRef(null);

    // Reset and load recent projects each time the menu opens
    useEffect(() => {
        if (!menuOpen) return;
        restoreFocus.current = document.activeElement;
        setQuery('');
        setActive(0);
        requestAnimationFrame(() => inputRef.current?.focus());
        if (isAuthenticated) {
            projectsApi
                .getAll({ limit: 20, sort: 'updatedAt', order: 'desc' })
                .then((data) => setProjects(data.projects || []))
                .catch(() => setProjects([]));
        }
        return () => {
            if (restoreFocus.current instanceof HTMLElement) restoreFocus.current.focus?.();
        };
    }, [menuOpen, isAuthenticated]);

    const commands = useMemo(() => {
        if (!menuOpen) return [];
        const go = (to) => () => navigate(to);
        const nav = [
            { id: 'go-home', label: 'Home', icon: Home, run: go('/') },
            { id: 'go-po', label: 'PO Processor', icon: ListChecks, keywords: 'recycled porcelain invoice purchase order', run: go('/po-processor') },
            ...(isAuthenticated
                ? [
                      { id: 'go-draft', label: 'New FCR draft', icon: FileText, keywords: 'upload create', run: go('/fcr-draft') },
                      { id: 'go-projects', label: 'Projects', icon: FolderOpen, run: go('/projects') },
                      { id: 'go-format', label: 'FCR format settings', icon: SlidersHorizontal, keywords: 'template date', run: go('/settings?tab=format') },
                      { id: 'go-settings', label: 'Settings', icon: Settings, keywords: 'profile team billing', run: go('/settings') },
                  ]
                : [
                      { id: 'go-login', label: 'Log in', icon: Home, run: go('/login') },
                      { id: 'go-register', label: 'Sign up', icon: Home, run: go('/register') },
                  ]),
        ].map((c) => ({ ...c, group: 'Go to' }));

        const projectCommands = projects.map((p) => ({
            id: `project-${p._id}`,
            group: 'Projects',
            label: p.name,
            hint: `${p.year} · ${p.copiedCount ?? 0}/${p.totalBoxes ?? 0}`,
            icon: Folder,
            keywords: `project ${p.year}`,
            run: go(`/project/${p._id}`),
        }));

        const theme = [
            { id: 'theme-system', label: 'Use system theme', icon: Monitor, run: () => setTheme('system') },
            { id: 'theme-light', label: 'Use light theme', icon: Sun, run: () => setTheme('light') },
            { id: 'theme-dark', label: 'Use dark theme', icon: Moon, run: () => setTheme('dark') },
        ].map((c) => ({ ...c, group: 'Theme', keywords: 'appearance mode' }));

        const help = [{ id: 'help-shortcuts', group: 'Help', label: 'Keyboard shortcuts', icon: Keyboard, shortcut: ['?'], run: openHelp }];

        const page = getPageCommands().map((c) => ({ group: 'This page', ...c }));
        return [...page, ...nav, ...projectCommands, ...theme, ...help];
    }, [menuOpen, isAuthenticated, projects, navigate, setTheme, openHelp, getPageCommands]);

    const results = useMemo(() => {
        const q = query.trim().toLowerCase();
        const matched = q
            ? commands.filter((c) => `${c.label} ${c.keywords || ''} ${c.group}`.toLowerCase().includes(q))
            : commands;
        return [...matched].sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
    }, [commands, query]);

    useEffect(() => setActive(0), [query]);

    useEffect(() => {
        listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [active]);

    if (!menuOpen) return null;

    const runCommand = (cmd) => {
        closeMenu();
        // Run after the menu has closed so focus/clipboard actions target the page
        setTimeout(() => cmd.run(), 0);
    };

    const onKeyDown = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((i) => Math.min(i + 1, results.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (results[active]) runCommand(results[active]);
        } else if (e.key === 'Escape') {
            e.preventDefault();
            closeMenu();
        }
    };

    let lastGroup = null;

    return (
        <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]" role="presentation">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] dark:bg-black/60" onClick={closeMenu} aria-hidden="true" />
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Command menu"
                className="animate-in relative w-full max-w-xl overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
                onKeyDown={onKeyDown}
            >
                <div className="flex items-center gap-3 border-b border-border px-4">
                    <Search className="h-4 w-4 shrink-0 text-fg-subtle" aria-hidden="true" />
                    <input
                        ref={inputRef}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Type a command or search projects…"
                        className="h-12 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-subtle focus-visible:shadow-none"
                        role="combobox"
                        aria-expanded="true"
                        aria-controls="command-list"
                        aria-activedescendant={results[active] ? `cmd-${results[active].id}` : undefined}
                    />
                    <kbd className="kbd">Esc</kbd>
                </div>

                <ul id="command-list" ref={listRef} role="listbox" className="max-h-[min(60vh,420px)] overflow-y-auto p-2">
                    {results.length === 0 && (
                        <li className="px-3 py-10 text-center text-sm text-fg-muted">No results for “{query}”</li>
                    )}
                    {results.map((cmd, i) => {
                        const showGroup = cmd.group !== lastGroup;
                        lastGroup = cmd.group;
                        const Icon = cmd.icon;
                        return (
                            <React.Fragment key={cmd.id}>
                                {showGroup && (
                                    <li role="presentation" className="label-mono px-3 pb-1.5 pt-3 first:pt-1.5">
                                        {cmd.group}
                                    </li>
                                )}
                                <li
                                    id={`cmd-${cmd.id}`}
                                    role="option"
                                    aria-selected={i === active}
                                    data-index={i}
                                    onMouseMove={() => setActive(i)}
                                    onClick={() => runCommand(cmd)}
                                    className={`flex h-10 cursor-pointer items-center gap-3 rounded-md px-3 text-sm transition-colors ${
                                        i === active ? 'bg-muted text-fg' : 'text-fg-muted'
                                    }`}
                                >
                                    {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />}
                                    <span className="min-w-0 flex-1 truncate">{cmd.label}</span>
                                    {cmd.hint && <span className="tabular shrink-0 font-mono text-[11px] text-fg-subtle">{cmd.hint}</span>}
                                    {cmd.shortcut && (
                                        <span className="flex shrink-0 gap-1">
                                            {cmd.shortcut.map((k) => (
                                                <kbd key={k} className="kbd">{k}</kbd>
                                            ))}
                                        </span>
                                    )}
                                </li>
                            </React.Fragment>
                        );
                    })}
                </ul>

                <div className="flex items-center justify-between gap-4 border-t border-border bg-bg-subtle px-4 py-2 text-[12px] text-fg-subtle">
                    <span className="flex items-center gap-1.5">
                        <kbd className="kbd">↑</kbd>
                        <kbd className="kbd">↓</kbd>
                        to navigate
                    </span>
                    <span className="flex items-center gap-1.5">
                        <kbd className="kbd"><CornerDownLeft className="h-3 w-3" /></kbd>
                        to run
                    </span>
                </div>
            </div>
        </div>
    );
};

export default CommandMenu;
