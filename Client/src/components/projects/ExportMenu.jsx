// src/components/projects/ExportMenu.jsx - Export ▾ on the project page: Excel, Word, or print / PDF
import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FileSpreadsheet, FileText, Printer, ListTodo } from 'lucide-react';

/**
 * @param {{ onExcel: () => void, onWord: () => void, onPrint: (which: 'all'|'not-copied') => void, remaining: number }} props
 */
const ExportMenu = ({ onExcel, onWord, onPrint, remaining }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const onDown = (e) => {
            if (ref.current && !ref.current.contains(e.target)) setOpen(false);
        };
        const onKey = (e) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const pick = (fn) => () => {
        setOpen(false);
        fn();
    };

    return (
        <div className="relative inline-block" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                aria-haspopup="menu"
                className="btn btn-secondary btn-sm"
            >
                <Download /> Export <ChevronDown className="text-fg-subtle" />
            </button>
            {open && (
                <div role="menu" className="menu-panel animate-in absolute left-0 top-full z-50 mt-2 w-64">
                    <button type="button" role="menuitem" className="menu-item" onClick={pick(onExcel)}>
                        <FileSpreadsheet /> Excel file (.xlsx)
                    </button>
                    <button type="button" role="menuitem" className="menu-item" onClick={pick(onWord)}>
                        <FileText /> Word file (.doc)
                    </button>
                    <button type="button" role="menuitem" className="menu-item" onClick={pick(() => onPrint('all'))}>
                        <Printer /> Print or save as PDF
                    </button>
                    <button
                        type="button"
                        role="menuitem"
                        className="menu-item disabled:pointer-events-none disabled:opacity-50"
                        onClick={pick(() => onPrint('not-copied'))}
                        disabled={remaining === 0}
                    >
                        <ListTodo /> Print boxes not copied yet
                        <span className="tabular ml-auto font-mono text-[12px] text-fg-subtle">{remaining}</span>
                    </button>
                </div>
            )}
        </div>
    );
};

export default ExportMenu;
