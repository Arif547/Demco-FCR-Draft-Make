// src/hooks/useBoxKeyboard.js - keyboard workflow for copying FCR boxes
//
//   Enter / C   copy the active box, then jump to the next uncopied box
//   J / ↓ / →   next box          K / ↑ / ←   previous box
//   N           next uncopied box  X           remove "copied" from the active box
//   /           focus search       1 / 2 / 3   filter All / Copied / Not copied
//   ?           shortcut help      Esc         clear selection / leave search
import { useCallback, useEffect, useRef, useState } from 'react';

const isTypingTarget = (el) =>
    el instanceof HTMLElement &&
    (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

const indexOfActive = ({ items, activeId }) => items.findIndex((it) => it.id === activeId);

// Next uncopied box after `fromIndex` (wrapping), skipping `skipId`
const findNextUncopied = ({ items, isCopied }, fromIndex, skipId) => {
    for (let step = 1; step <= items.length; step += 1) {
        const it = items[(fromIndex + step + items.length) % items.length];
        if (it && it.id !== skipId && !isCopied(it.id)) return it;
    }
    return null;
};

/**
 * @param {Object} opts
 * @param {Array<{id:string}>} opts.items      Boxes in display order (already filtered)
 * @param {(id:string)=>boolean} opts.isCopied
 * @param {(item)=>Promise|void} opts.onCopy   Copy one box (clipboard + mark copied)
 * @param {(item)=>void} [opts.onUncopy]       Remove the copied mark
 * @param {(f:'all'|'copied'|'not-copied')=>void} [opts.onFilter]
 * @param {{current:HTMLInputElement|null}} [opts.searchRef]
 * @param {()=>void} [opts.onAllCopied]        Called when Enter finds nothing left to copy
 * @param {()=>void} [opts.onHelp]             Called on "?"
 * @param {(item)=>void} [opts.onEdit]         Called on "E" to edit the selected box
 * @param {boolean} [opts.enabled=true]
 */
export default function useBoxKeyboard({
    items,
    isCopied,
    onCopy,
    onUncopy,
    onFilter,
    searchRef,
    onAllCopied,
    onHelp,
    onEdit,
    enabled = true,
}) {
    const [activeId, setActiveId] = useState(null);
    const nodes = useRef(new Map());
    // Keep the latest values for the single, stable keydown listener
    const latest = useRef({});
    latest.current = { items, isCopied, onCopy, onUncopy, onFilter, searchRef, onAllCopied, onHelp, onEdit, activeId };

    // Scroll the active box into view (cards carry scroll-margin for the sticky header)
    useEffect(() => {
        if (activeId) nodes.current.get(activeId)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, [activeId]);

    const move = useCallback((delta) => {
        const { items: list } = latest.current;
        if (!list.length) return;
        const i = indexOfActive(latest.current);
        const next = i === -1 ? (delta > 0 ? 0 : list.length - 1) : Math.min(Math.max(i + delta, 0), list.length - 1);
        setActiveId(list[next].id);
    }, []);

    const copyActiveAndAdvance = useCallback(async () => {
        const { items: list, isCopied: copied, onCopy: copy, onAllCopied: allDone } = latest.current;
        if (!list.length) return;

        let i = indexOfActive(latest.current);
        // Nothing selected yet: start at the first uncopied box (or the first box)
        if (i === -1) {
            const first = list.find((it) => !copied(it.id)) || list[0];
            i = list.indexOf(first);
        }
        const target = list[i];
        await copy(target);

        const next = findNextUncopied(latest.current, i, target.id);
        if (next) setActiveId(next.id);
        else {
            setActiveId(target.id);
            allDone?.();
        }
    }, []);

    const jumpToNextUncopied = useCallback(() => {
        const { items: list, isCopied: copied, onAllCopied: allDone } = latest.current;
        if (!list.length) return;
        const next = findNextUncopied(latest.current, indexOfActive(latest.current), null);
        if (next) setActiveId(next.id);
        else if (list.every((it) => copied(it.id))) allDone?.();
    }, []);

    useEffect(() => {
        if (!enabled) return undefined;

        const onKeyDown = (e) => {
            if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
            const { items: list, onUncopy: uncopy, onFilter: filter, searchRef: search, onHelp: help, isCopied: copied } =
                latest.current;

            // In a text field only Escape matters: leave the field so shortcuts work again
            if (isTypingTarget(e.target)) {
                if (e.key === 'Escape' && e.target === search?.current) {
                    e.target.blur();
                    e.preventDefault();
                }
                return;
            }
            // Let buttons/links handle their own Enter/Space
            if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof HTMLElement && e.target.closest('button, a')) {
                return;
            }

            const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
            switch (key) {
                case 'j':
                case 'ArrowDown':
                case 'ArrowRight':
                    move(1);
                    break;
                case 'k':
                case 'ArrowUp':
                case 'ArrowLeft':
                    move(-1);
                    break;
                case 'Enter':
                case 'c':
                    copyActiveAndAdvance();
                    break;
                case 'n':
                    jumpToNextUncopied();
                    break;
                case 'x': {
                    const it = list[indexOfActive(latest.current)];
                    if (it && copied(it.id)) uncopy?.(it);
                    break;
                }
                case 'e': {
                    const it = list[indexOfActive(latest.current)];
                    if (!it || !latest.current.onEdit) return;
                    latest.current.onEdit(it);
                    break;
                }
                case '/':
                    if (e.shiftKey || !search?.current) return; // Shift+/ is "?" (help)
                    search.current.focus();
                    search.current.select?.();
                    break;
                case '1':
                    filter?.('all');
                    break;
                case '2':
                    filter?.('copied');
                    break;
                case '3':
                    filter?.('not-copied');
                    break;
                case '?':
                    help?.();
                    break;
                case 'Escape':
                    if (!latest.current.activeId) return;
                    setActiveId(null);
                    break;
                default:
                    return;
            }
            e.preventDefault();
        };

        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [enabled, move, copyActiveAndAdvance, jumpToNextUncopied]);

    /** Spread onto each box: registers its node and marks the active one. */
    const getBoxProps = (item) => ({
        ref: (node) => {
            if (node) nodes.current.set(item.id, node);
            else nodes.current.delete(item.id);
        },
        'data-box-id': item.id,
        'data-active': activeId === item.id ? 'true' : undefined,
        'aria-current': activeId === item.id ? 'true' : undefined,
    });

    return { activeId, setActiveId, getBoxProps, copyActiveAndAdvance, jumpToNextUncopied };
}

/** Classes for the active box ring + scroll margins under the sticky header. */
export const ACTIVE_BOX_CLASSES =
    'scroll-mt-36 scroll-mb-8 data-[active=true]:ring-2 data-[active=true]:ring-fg data-[active=true]:ring-offset-2 data-[active=true]:ring-offset-bg';
