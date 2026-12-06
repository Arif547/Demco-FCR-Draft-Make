import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router';
import {
    Copy, Check, X, ArrowLeft, Search, FileQuestion, SearchX, RotateCcw, Keyboard, ArrowDownToLine, Pencil,
    FileSpreadsheet, FileText, Printer, Archive, ArchiveRestore, StickyNote,
} from 'lucide-react';
import { projectsApi } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import useBoxKeyboard, { ACTIVE_BOX_CLASSES } from '../hooks/useBoxKeyboard';
import { useCommands, usePageCommands } from '../context/commands';
import KeyboardHint from '../components/command/KeyboardHint';
import BoxTextEditor from '../components/fcr/BoxTextEditor';
import BoxNote from '../components/fcr/BoxNote';
import ExportMenu from '../components/projects/ExportMenu';
import { exportProjectDoc, exportProjectExcel, printProject } from '../utils/projectExport';

const BackLink = ({ onClick }) => (
    <button
        type="button"
        onClick={onClick}
        className="mb-6 inline-flex items-center gap-1.5 text-[13px] text-fg-muted transition-colors hover:text-fg"
    >
        <ArrowLeft className="h-3.5 w-3.5" />
        Projects
    </button>
);

const CenteredState = ({ icon, title, description, action }) => {
    const Icon = icon;
    return (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-border-strong px-6 py-20 text-center">
            <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface shadow-sm">
                <Icon className="h-5 w-5 text-fg-muted" />
            </div>
            <h2 className="heading-sm mb-1.5">{title}</h2>
            <p className="copy max-w-sm">{description}</p>
            {action}
        </div>
    );
};

// How often an open project checks for teammates' copies (only while the tab is visible)
const COPY_SYNC_MS = 15000;

/** "3:10 PM" today, otherwise "Dec 4, 3:10 PM" */
const copiedWhen = (at) => {
    const d = new Date(at);
    const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    return d.toDateString() === new Date().toDateString()
        ? time
        : `${d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${time}`;
};

const ProjectDetailPage = () => {
    const { projectId } = useParams();
    const navigate = useNavigate();
    // ?box=box_N: opened from the invoice search on the Projects page
    const [searchParams, setSearchParams] = useSearchParams();
    const linkedBoxId = searchParams.get('box');
    const [project, setProject] = useState(null);
    const [loading, setLoading] = useState(true);
    const [copiedBoxes, setCopiedBoxes] = useState({});
    // Who copied each box and when: { [boxId]: { by, byId, at } }
    const [copyLog, setCopyLog] = useState({});
    const { user, organization } = useAuth();
    const myId = user?.id ? String(user.id) : null;
    // While a copy of ours is still being saved, skip checking for teammates' copies,
    // so an older answer from the server can't undo it
    const pendingCopies = useRef(0);
    const [searchTerm, setSearchTerm] = useState('');
    const [filter, setFilter] = useState('all');
    const [toast, setToast] = useState(null);
    // The box whose text is being edited by hand (null = none)
    const [editingId, setEditingId] = useState(null);
    // The box whose note is being written (null = none)
    const [noteId, setNoteId] = useState(null);
    const searchRef = useRef(null);
    const toastTimer = useRef(null);
    const { openHelp, menuOpen, helpOpen } = useCommands();

    const showToast = (text, icon = 'check', ms = 1800) => {
        clearTimeout(toastTimer.current);
        setToast({ text, icon, id: Date.now() });
        toastTimer.current = setTimeout(() => setToast(null), ms);
    };
    useEffect(() => () => clearTimeout(toastTimer.current), []);

    useEffect(() => {
        if (projectId) {
            loadProject();
        }
    }, [projectId]);

    const loadProject = async () => {
        try {
            setLoading(true);
            const data = await projectsApi.getById(projectId);
            setProject(data);
            setCopiedBoxes(data.copiedBoxes || {});
            setCopyLog(data.copyLog || {});
        } catch (error) {
            console.error('Failed to load project:', error);
        } finally {
            setLoading(false);
        }
    };

    const copyToClipboard = async (boxId, content) => {
        try {
            await navigator.clipboard.writeText(content);

            // Update local state immediately
            setCopiedBoxes(prev => ({ ...prev, [boxId]: true }));
            setCopyLog(prev => ({ ...prev, [boxId]: { by: user?.name, byId: myId, at: new Date().toISOString() } }));

            // Update server
            pendingCopies.current += 1;
            try {
                const res = await projectsApi.updateCopyStatus(projectId, boxId, true);
                if (res?.copyLog?.[boxId]) setCopyLog(prev => ({ ...prev, [boxId]: res.copyLog[boxId] }));
            } catch (err) {
                console.error('Failed to sync copy status:', err);
                // Don't revert — local state is more important for UX
            } finally {
                pendingCopies.current -= 1;
            }
        } catch (error) {
            console.error('Failed to copy:', error);
        }
    };

    const removeCopyStatus = async (boxId) => {
        // Update local state immediately
        setCopiedBoxes(prev => {
            const newState = { ...prev };
            delete newState[boxId];
            return newState;
        });

        setCopyLog(prev => {
            const next = { ...prev };
            delete next[boxId];
            return next;
        });

        // Update server
        pendingCopies.current += 1;
        try {
            await projectsApi.updateCopyStatus(projectId, boxId, false);
        } catch (err) {
            console.error('Failed to sync copy status:', err);
        } finally {
            pendingCopies.current -= 1;
        }
    };

    // --- Teammates' copies -------------------------------------------------
    const latest = useRef({});
    latest.current = { copiedBoxes, project };

    const refreshCopyStatus = useCallback(async () => {
        if (!projectId || pendingCopies.current > 0 || document.visibilityState !== 'visible') return;
        let data;
        try {
            data = await projectsApi.getCopyStatus(projectId);
        } catch {
            return; // offline for a moment: try again next time
        }
        if (pendingCopies.current > 0) return;

        const before = latest.current.copiedBoxes;
        const now = data.copiedBoxes || {};
        const notes = data.notes || {};
        const noteBy = (n) => (n?.byId === myId ? null : n?.by || 'A teammate');
        const newNotes = (latest.current.project?.processedData || []).filter(
            (b) => notes[b.id] && notes[b.id].at !== b.note?.at && noteBy(notes[b.id])
        );
        setProject((prev) => {
            if (!prev?.processedData) return prev;
            let changed = false;
            const processedData = prev.processedData.map((b) => {
                const n = notes[b.id] || null;
                if ((b.note?.at || null) === (n?.at || null) && (b.note?.text || null) === (n?.text || null)) return b;
                changed = true;
                return { ...b, note: n };
            });
            return changed ? { ...prev, processedData } : prev;
        });
        const log = data.copyLog || {};
        const byOthers = Object.keys(now).filter((id) => now[id] && !before[id] && log[id]?.byId !== myId);

        setCopiedBoxes(now);
        setCopyLog(log);

        if (newNotes.length && !byOthers.length) {
            const n = notes[newNotes[0].id];
            showToast(
                newNotes.length === 1
                    ? `${noteBy(n)} left a note on invoice ${newNotes[0].invoiceNo}`
                    : `${newNotes.length} new notes from teammates`,
                'check',
                4000
            );
        }

        if (byOthers.length) {
            const names = [...new Set(byOthers.map((id) => log[id]?.by || 'A teammate'))];
            const who = names.length === 1 ? names[0] : `${names.length} teammates`;
            const box = latest.current.project?.processedData?.find((b) => b.id === byOthers[0]);
            showToast(
                byOthers.length === 1 && box ? `${who} copied invoice ${box.invoiceNo}` : `${who} copied ${byOthers.length} boxes`,
                'check',
                4000
            );
        }
    }, [projectId, myId]);

    useEffect(() => {
        if (!project) return undefined;
        const timer = setInterval(refreshCopyStatus, COPY_SYNC_MS);
        const onVisible = () => document.visibilityState === 'visible' && refreshCopyStatus();
        window.addEventListener('focus', refreshCopyStatus);
        document.addEventListener('visibilitychange', onVisible);
        return () => {
            clearInterval(timer);
            window.removeEventListener('focus', refreshCopyStatus);
            document.removeEventListener('visibilitychange', onVisible);
        };
    }, [project?._id, refreshCopyStatus]); // eslint-disable-line react-hooks/exhaustive-deps -- start once the project is loaded

    const getFilteredData = () => {
        if (!project?.processedData) return [];

        let filtered = project.processedData;

        if (searchTerm) {
            filtered = filtered.filter(item =>
                item.invoiceNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                item.description?.toLowerCase().includes(searchTerm.toLowerCase())
            );
        }

        if (filter === 'copied') {
            filtered = filtered.filter(item => copiedBoxes[item.id]);
        } else if (filter === 'not-copied') {
            filtered = filtered.filter(item => !copiedBoxes[item.id]);
        } else if (filter === 'notes') {
            filtered = filtered.filter(item => item.note?.text);
        }

        return filtered;
    };

    const filteredData = getFilteredData();

    // Keyboard workflow: Enter copies the selected box and moves to the next uncopied one
    const keyboard = useBoxKeyboard({
        items: filteredData,
        isCopied: (id) => Boolean(copiedBoxes[id]),
        onCopy: async (item) => {
            await copyToClipboard(item.id, item.formattedText);
            showToast(`Copied invoice ${item.invoiceNo}`);
        },
        onUncopy: (item) => {
            removeCopyStatus(item.id);
            showToast(`Invoice ${item.invoiceNo} marked as not copied`, 'undo');
        },
        onFilter: setFilter,
        searchRef,
        onAllCopied: () => showToast('Every box is copied', 'done'),
        onEdit: (item) => setEditingId(item.id),
        enabled: Boolean(project) && !menuOpen && !helpOpen,
    });

    // Opened from the invoice search: show every box, select the linked one and bring it into view
    useEffect(() => {
        if (!project || !linkedBoxId) return undefined;
        const box = project.processedData?.find((b) => b.id === linkedBoxId);
        setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            next.delete('box');
            return next;
        }, { replace: true });
        if (!box) {
            showToast('That box is no longer in this project', 'undo');
            return undefined;
        }
        setSearchTerm('');
        setFilter('all');
        keyboard.setActiveId(box.id);
        showToast(`Found invoice ${box.invoiceNo}`);
        const frame = requestAnimationFrame(() => {
            document.querySelector(`[data-box-id="${CSS.escape(box.id)}"]`)
                ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        });
        return () => cancelAnimationFrame(frame);
        // Runs once per link: the box param is removed straight away
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [project, linkedBoxId]);

    // Save a hand edit to one box on the server (text = null restores the generated text)
    const saveBoxEdit = async (item, text) => {
        const { box } = await projectsApi.updateBox(project._id, item.id, text === null ? { restore: true } : { text });
        setProject((prev) => ({
            ...prev,
            processedData: prev.processedData.map((b) => (b.id === box.id ? { ...b, ...box } : b)),
        }));
        setEditingId(null);
        showToast(text === null ? `Invoice ${item.invoiceNo}: original text restored` : `Invoice ${item.invoiceNo} edited`, 'check');
    };

    // Save, change or remove (empty text) the note on one box
    const saveNote = async (item, text) => {
        pendingCopies.current += 1;
        try {
            const { note } = await projectsApi.updateBoxNote(project._id, item.id, text);
            setProject((prev) => ({
                ...prev,
                processedData: prev.processedData.map((b) => (b.id === item.id ? { ...b, note } : b)),
            }));
            setNoteId(null);
            showToast(note ? `Note saved on invoice ${item.invoiceNo}` : `Note removed from invoice ${item.invoiceNo}`, note ? 'check' : 'undo');
        } finally {
            pendingCopies.current -= 1;
        }
    };

    const exportExcel = () => {
        exportProjectExcel(project, copiedBoxes);
        showToast('Excel file downloaded', 'done');
    };
    const exportWord = () => {
        exportProjectDoc(project, copiedBoxes, organization?.company);
        showToast('Word file downloaded', 'done');
    };
    const [archiving, setArchiving] = useState(false);
    // Archived projects leave the main Projects list but still open, copy and search as usual
    const toggleArchive = async () => {
        const archived = !project.isArchived;
        setArchiving(true);
        try {
            await projectsApi.archive([project._id], archived);
            setProject((prev) => ({ ...prev, isArchived: archived }));
            showToast(archived ? 'Archived. It’s under Projects → Archived.' : 'Back in your active projects');
        } catch (err) {
            showToast(`Couldn’t ${archived ? 'archive' : 'restore'}: ${err.message}`, 'undo');
        } finally {
            setArchiving(false);
        }
    };

    const printBoxes = (which) => {
        if (!printProject(project, copiedBoxes, which, organization?.company)) {
            showToast('Your browser blocked the print window. Allow pop-ups for this site.', 'undo');
        }
    };

    usePageCommands(
        project
            ? [
                  { id: 'export-excel', label: 'Export project to Excel', icon: FileSpreadsheet, keywords: 'download xlsx', run: exportExcel },
                  { id: 'export-doc', label: 'Export project to Word (.doc)', icon: FileText, keywords: 'download word doc', run: exportWord },
                  { id: 'export-print', label: 'Print or save as PDF', icon: Printer, keywords: 'export pdf', run: () => printBoxes('all') },
                  project.isArchived
                      ? { id: 'project-restore', label: 'Restore project from archive', icon: ArchiveRestore, keywords: 'unarchive', run: toggleArchive }
                      : { id: 'project-archive', label: 'Archive project', icon: Archive, keywords: 'hide finished', run: toggleArchive },
                  { id: 'copy-next', label: 'Copy next box', icon: Copy, shortcut: ['Enter'], run: keyboard.copyActiveAndAdvance },
                  { id: 'next-uncopied', label: 'Jump to next uncopied box', icon: ArrowDownToLine, shortcut: ['N'], run: keyboard.jumpToNextUncopied },
                  { id: 'search-boxes', label: 'Search boxes', icon: Search, shortcut: ['/'], run: () => searchRef.current?.focus() },
                  { id: 'filter-all', label: 'Show all boxes', shortcut: ['1'], keywords: 'filter', run: () => setFilter('all') },
                  { id: 'filter-copied', label: 'Show copied boxes', shortcut: ['2'], keywords: 'filter', run: () => setFilter('copied') },
                  { id: 'filter-not', label: 'Show boxes not copied yet', shortcut: ['3'], keywords: 'filter remaining', run: () => setFilter('not-copied') },
                  { id: 'filter-notes', label: 'Show boxes with notes', icon: StickyNote, keywords: 'filter flagged comments', run: () => setFilter('notes') },
              ]
            : []
    );

    if (loading) {
        return (
            <div className="container-page py-10" aria-busy="true">
                <div className="skeleton mb-6 h-4 w-20" />
                <div className="skeleton mb-3 h-9 w-72 max-w-full" />
                <div className="skeleton mb-8 h-4 w-40" />
                <div className="skeleton mb-6 h-10 w-full" />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 6 }, (_, i) => (
                        <div key={i} className="card">
                            <div className="card-header">
                                <div className="skeleton h-4 w-1/2" />
                            </div>
                            <div className="space-y-2.5 p-5">
                                {Array.from({ length: 7 }, (_, j) => (
                                    <div key={j} className="skeleton h-3" style={{ width: `${60 + ((i + j) % 4) * 10}%` }} />
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
                <span className="sr-only">Loading project...</span>
            </div>
        );
    }

    if (!projectId) {
        return (
            <div className="container-page py-10">
                <BackLink onClick={() => navigate('/projects')} />
                <CenteredState
                    icon={FileQuestion}
                    title="Invalid project URL"
                    description="No project ID found in URL."
                    action={
                        <button
                            type="button"
                            onClick={() => navigate('/projects')}
                            className="btn btn-primary btn-sm mt-6"
                        >
                            Go to Dashboard
                        </button>
                    }
                />
            </div>
        );
    }

    if (!project) {
        return (
            <div className="container-page py-10">
                <BackLink onClick={() => navigate('/projects')} />
                <CenteredState
                    icon={FileQuestion}
                    title="Project not found"
                    description="The requested project could not be loaded."
                    action={
                        <button
                            type="button"
                            onClick={() => navigate('/projects')}
                            className="btn btn-primary btn-sm mt-6"
                        >
                            Go to Dashboard
                        </button>
                    }
                />
            </div>
        );
    }

    const copiedCount = Object.values(copiedBoxes).filter(Boolean).length;
    const totalCount = project.processedData?.length || 0;
    const progressPercent = totalCount > 0 ? (copiedCount / totalCount) * 100 : 0;

    const filterOptions = [
        { value: 'all', label: 'All', count: totalCount },
        { value: 'copied', label: 'Copied', count: copiedCount },
        { value: 'not-copied', label: 'Not copied', count: Math.max(totalCount - copiedCount, 0) },
    ];
    const noteCount = project.processedData?.filter((b) => b.note?.text).length || 0;
    // Only offered once some box has a note
    if (noteCount > 0 || filter === 'notes') filterOptions.push({ value: 'notes', label: 'Notes', count: noteCount });

    return (
        <div>
            {/* Header */}
            <div className="container-page pt-10 pb-8">
                <BackLink onClick={() => navigate('/projects')} />
                <div className="flex flex-wrap items-end justify-between gap-6">
                    <div className="min-w-0">
                        <div className="mb-2 flex flex-wrap items-center gap-3">
                            <h1 className="heading-lg min-w-0 break-words">{project.name}</h1>
                            {project.year && (
                                <span className="badge badge-outline tabular font-mono">{project.year}</span>
                            )}
                            {project.isArchived && (
                                <span className="badge badge-amber"><Archive /> Archived</span>
                            )}
                        </div>
                        <p className="text-[13px] text-fg-subtle">
                            Created {new Date(project.createdAt).toLocaleDateString()}
                            {' · '}
                            {project.fcrTemplateName || 'Standard'} format
                        </p>
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                            <ExportMenu
                                onExcel={exportExcel}
                                onWord={exportWord}
                                onPrint={printBoxes}
                                remaining={Math.max(totalCount - copiedCount, 0)}
                            />
                            <button
                                type="button"
                                onClick={toggleArchive}
                                disabled={archiving}
                                className="btn btn-ghost btn-sm"
                                title={project.isArchived ? 'Put it back in your main Projects list' : 'Hide it from your main Projects list. It stays searchable.'}
                            >
                                {archiving ? <span className="spinner" /> : project.isArchived ? <ArchiveRestore /> : <Archive />}
                                {project.isArchived ? 'Restore' : 'Archive'}
                            </button>
                        </div>
                    </div>

                    {/* Progress */}
                    <div className="w-full sm:w-56">
                        <div className="mb-2 flex items-center justify-between gap-3">
                            <span className="label-mono">Progress</span>
                            <span className="tabular font-mono text-[13px] text-fg">
                                {copiedCount} / {totalCount}
                                <span className="text-fg-subtle"> copied</span>
                            </span>
                        </div>
                        <div className={`progress ${progressPercent >= 100 ? 'progress-success' : ''}`}>
                            <span style={{ width: `${progressPercent}%` }} />
                        </div>
                    </div>
                </div>
            </div>

            {/* Search & Filter toolbar */}
            <div className="sticky top-16 z-30 border-y border-border bg-bg/80 backdrop-blur-md supports-[backdrop-filter]:bg-bg/70">
                <div className="container-page flex flex-col gap-3 py-3 md:flex-row md:items-center md:justify-between">
                    <div className="relative w-full md:max-w-sm">
                        <Search
                            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle"
                            aria-hidden="true"
                        />
                        <input
                            ref={searchRef}
                            type="text"
                            placeholder="Search by invoice or description..."
                            aria-label="Search by invoice or description"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="input input-with-icon h-9 pr-9"
                        />
                        {!searchTerm && (
                            <kbd className="kbd pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" aria-hidden="true">/</kbd>
                        )}
                        {searchTerm && (
                            <button
                                type="button"
                                onClick={() => setSearchTerm('')}
                                className="btn btn-ghost btn-icon btn-sm absolute right-0.5 top-1/2 h-8 -translate-y-1/2"
                                aria-label="Clear search"
                            >
                                <X />
                            </button>
                        )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        {filteredData.length > 0 && filteredData.length !== totalCount && (
                            <p className="tabular text-[13px] text-fg-subtle">
                                Showing {filteredData.length} of {totalCount} boxes
                            </p>
                        )}
                        <button
                            type="button"
                            onClick={openHelp}
                            className="btn btn-ghost btn-sm hidden md:inline-flex"
                            title="Keyboard shortcuts"
                        >
                            <Keyboard />
                            Shortcuts
                            <kbd className="kbd">?</kbd>
                        </button>
                        <div className="segmented" role="group" aria-label="Filter entries">
                            {filterOptions.map((f) => (
                                <button
                                    key={f.value}
                                    type="button"
                                    onClick={() => setFilter(f.value)}
                                    aria-pressed={filter === f.value}
                                    className="inline-flex items-center gap-1.5"
                                >
                                    {f.label}
                                    <span className="tabular font-mono text-[11px] text-fg-subtle">{f.count}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

            {/* Content */}
            <div className="container-page py-8">
                {filteredData.length === 0 ? (
                    <CenteredState
                        icon={totalCount === 0 ? FileQuestion : SearchX}
                        title={totalCount === 0 ? 'No data available' : 'No matching results'}
                        description={
                            totalCount === 0
                                ? "This project doesn't have any processed data."
                                : 'Try adjusting your search or filter.'
                        }
                    />
                ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {filteredData.map((item) => {
                            const isCopied = Boolean(copiedBoxes[item.id]);
                            const isEditing = editingId === item.id;

                            return (
                                <article
                                    key={item.id}
                                    {...keyboard.getBoxProps(item)}
                                    onClick={() => keyboard.setActiveId(item.id)}
                                    className={`card flex flex-col transition-[color,background-color,border-color,box-shadow] ${ACTIVE_BOX_CLASSES} ${
                                        isEditing ? 'ring-2 ring-fg/20' : isCopied ? 'bg-bg-subtle' : 'card-hover'
                                    }`}
                                >
                                    {/* Header */}
                                    <div className="card-header flex items-center gap-3 py-3">
                                        <span className="tabular font-mono text-xs text-fg-subtle">
                                            #{String(item.index).padStart(2, '0')}
                                        </span>
                                        <h3 className={`min-w-0 flex-1 truncate text-sm font-medium ${isCopied ? 'text-fg-muted' : 'text-fg'}`}>
                                            Invoice <span className="font-mono">{item.invoiceNo}</span>
                                        </h3>
                                        {item.note?.text && !isEditing && (
                                            <span className="badge badge-amber" title={item.note.text}>
                                                <StickyNote /> Note
                                            </span>
                                        )}
                                        {item.edited && (
                                            <span className="badge badge-blue" title="Text changed by hand">
                                                <Pencil /> Edited
                                            </span>
                                        )}
                                        {isCopied ? (
                                            <span className="badge badge-green">
                                                <Check /> Copied
                                            </span>
                                        ) : (
                                            <span className="badge badge-outline">Not copied</span>
                                        )}
                                    </div>

                                    {/* Content */}
                                    {isEditing ? (
                                        <BoxTextEditor
                                            item={item}
                                            onSave={(text) => saveBoxEdit(item, text)}
                                            onRestore={() => saveBoxEdit(item, null)}
                                            onCancel={() => setEditingId(null)}
                                        />
                                    ) : (
                                        <pre
                                            className={`flex-1 whitespace-pre-wrap break-words px-5 py-4 font-mono text-[12.5px] leading-6 ${
                                                isCopied ? 'text-fg-muted' : 'text-fg'
                                            }`}
                                        >
                                            {item.formattedText}
                                        </pre>
                                    )}
                                    {isCopied && !isEditing && copyLog[item.id]?.at && (
                                        <p className="-mt-2 px-5 pb-3 text-[12px] text-fg-subtle">
                                            Copied by {copyLog[item.id].byId && copyLog[item.id].byId === myId ? 'you' : copyLog[item.id].by || 'a teammate'}
                                            {' · '}
                                            <time dateTime={copyLog[item.id].at}>{copiedWhen(copyLog[item.id].at)}</time>
                                        </p>
                                    )}

                                    {!isEditing && (
                                        <BoxNote
                                            note={item.note}
                                            myId={myId}
                                            invoiceNo={item.invoiceNo}
                                            editing={noteId === item.id}
                                            onEdit={() => {
                                                keyboard.setActiveId(item.id);
                                                setNoteId(item.id);
                                            }}
                                            onCancel={() => setNoteId(null)}
                                            onSave={(text) => saveNote(item, text)}
                                        />
                                    )}

                                    {/* Actions */}
                                    {!isEditing && (
                                    <div className="card-footer flex items-center justify-end gap-2">
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                keyboard.setActiveId(item.id);
                                                setEditingId(item.id);
                                            }}
                                            className="btn btn-ghost btn-sm"
                                            aria-label={`Edit the text of invoice ${item.invoiceNo}`}
                                            title="Edit text (E)"
                                        >
                                            <Pencil /> Edit
                                        </button>
                                        {!item.note?.text && noteId !== item.id && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    keyboard.setActiveId(item.id);
                                                    setNoteId(item.id);
                                                }}
                                                className="btn btn-ghost btn-icon btn-sm -ml-1"
                                                aria-label={`Add a note to invoice ${item.invoiceNo}`}
                                                title="Leave a note for the team"
                                            >
                                                <StickyNote />
                                            </button>
                                        )}
                                        <span className="mr-auto" aria-hidden="true" />
                                        {isCopied && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    removeCopyStatus(item.id);
                                                }}
                                                className="btn btn-ghost btn-sm"
                                                title="Remove copied status"
                                            >
                                                <RotateCcw />
                                                Reset
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => copyToClipboard(item.id, item.formattedText)}
                                            className="btn btn-secondary btn-sm"
                                            aria-label={isCopied ? `Copied, copy invoice ${item.invoiceNo} again` : `Copy invoice ${item.invoiceNo}`}
                                        >
                                            {isCopied ? (
                                                <>
                                                    <Check className="text-success" />
                                                    Copied
                                                </>
                                            ) : (
                                                <>
                                                    <Copy />
                                                    Copy
                                                </>
                                            )}
                                        </button>
                                    </div>
                                    )}
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>

            {filteredData.length > 0 && <KeyboardHint toast={toast} />}
        </div>
    );
};

export default ProjectDetailPage;
