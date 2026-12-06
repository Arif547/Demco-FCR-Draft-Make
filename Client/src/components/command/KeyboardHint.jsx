// src/components/command/KeyboardHint.jsx - bottom-center shortcut hint that turns into copy feedback
import React from 'react';
import { Check, RotateCcw, PartyPopper } from 'lucide-react';

/**
 * @param {{ toast: { text: string, icon?: 'check'|'undo'|'done', id: number } | null }} props
 */
const KeyboardHint = ({ toast }) => (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-40 hidden -translate-x-1/2 md:block">
        {toast ? (
            <div key={toast.id} className="toast animate-in" role="status">
                {toast.icon === 'done' ? (
                    <PartyPopper className="h-4 w-4 text-success" aria-hidden="true" />
                ) : toast.icon === 'undo' ? (
                    <RotateCcw className="h-4 w-4 text-fg-muted" aria-hidden="true" />
                ) : (
                    <Check className="h-4 w-4 text-success" aria-hidden="true" />
                )}
                {toast.text}
            </div>
        ) : (
            <div className="flex items-center gap-3 rounded-full border border-border bg-surface/90 px-3.5 py-1.5 text-[12px] text-fg-subtle shadow-sm backdrop-blur">
                <span className="flex items-center gap-1">
                    <kbd className="kbd">Enter</kbd> copy &amp; next
                </span>
                <span className="flex items-center gap-1">
                    <kbd className="kbd">J</kbd>
                    <kbd className="kbd">K</kbd> move
                </span>
                <span className="flex items-center gap-1">
                    <kbd className="kbd">?</kbd> shortcuts
                </span>
            </div>
        )}
    </div>
);

export default KeyboardHint;
