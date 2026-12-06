// src/components/command/ShortcutsDialog.jsx - "?" keyboard shortcut reference
import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { useCommands, MOD_KEY } from '../../context/commands';

const SECTIONS = [
    {
        title: 'Copying boxes',
        items: [
            { keys: ['Enter'], alt: ['C'], label: 'Copy the selected box and jump to the next uncopied one' },
            { keys: ['N'], label: 'Jump to the next uncopied box' },
            { keys: ['J'], alt: ['↓'], label: 'Next box' },
            { keys: ['K'], alt: ['↑'], label: 'Previous box' },
            { keys: ['X'], label: 'Remove “copied” from the selected box' },
            { keys: ['E'], label: 'Edit the selected box’s text' },
            { keys: ['Esc'], label: 'Clear the selection' },
        ],
    },
    {
        title: 'Find & filter',
        items: [
            { keys: ['/'], label: 'Search boxes' },
            { keys: ['1'], label: 'Show all boxes' },
            { keys: ['2'], label: 'Show copied boxes' },
            { keys: ['3'], label: 'Show boxes not copied yet' },
        ],
    },
    {
        title: 'Anywhere',
        items: [
            { keys: [MOD_KEY, 'K'], label: 'Open the command menu' },
            { keys: ['?'], label: 'Show this list' },
        ],
    },
];

const ShortcutsDialog = () => {
    const { helpOpen, closeHelp } = useCommands();
    const closeRef = useRef(null);

    useEffect(() => {
        if (!helpOpen) return undefined;
        const previous = document.activeElement;
        requestAnimationFrame(() => closeRef.current?.focus());
        const onKey = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                closeHelp();
            }
        };
        window.addEventListener('keydown', onKey, true);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            if (previous instanceof HTMLElement) previous.focus?.();
        };
    }, [helpOpen, closeHelp]);

    if (!helpOpen) return null;

    return (
        <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[10vh]" role="presentation">
            <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] dark:bg-black/60" onClick={closeHelp} aria-hidden="true" />
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="shortcuts-title"
                className="animate-in relative w-full max-w-lg overflow-hidden rounded-xl border border-border bg-surface shadow-lg"
            >
                <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                    <h2 id="shortcuts-title" className="text-[15px] font-semibold tracking-[-0.01em]">Keyboard shortcuts</h2>
                    <button ref={closeRef} type="button" onClick={closeHelp} className="btn btn-ghost btn-icon btn-sm" aria-label="Close">
                        <X />
                    </button>
                </div>
                <div className="max-h-[70vh] space-y-5 overflow-y-auto px-5 py-4">
                    {SECTIONS.map((section) => (
                        <section key={section.title}>
                            <h3 className="label-mono mb-2">{section.title}</h3>
                            <ul className="divide-y divide-border">
                                {section.items.map((item) => (
                                    <li key={item.label} className="flex items-center justify-between gap-4 py-2">
                                        <span className="text-sm text-fg-muted">{item.label}</span>
                                        <span className="flex shrink-0 items-center gap-1">
                                            {item.keys.map((k) => (
                                                <kbd key={k} className="kbd">{k}</kbd>
                                            ))}
                                            {item.alt && (
                                                <>
                                                    <span className="px-0.5 text-[11px] text-fg-subtle">or</span>
                                                    {item.alt.map((k) => (
                                                        <kbd key={k} className="kbd">{k}</kbd>
                                                    ))}
                                                </>
                                            )}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </section>
                    ))}
                </div>
                <p className="border-t border-border bg-bg-subtle px-5 py-2.5 text-[12px] text-fg-subtle">
                    Box shortcuts work on FCR Draft and project pages when you aren’t typing in a field.
                </p>
            </div>
        </div>
    );
};

export default ShortcutsDialog;
