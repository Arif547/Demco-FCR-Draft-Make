import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
    Upload, Download, Search, X, RotateCcw, Save, Eye, AlertCircle, CheckCircle, Loader, Database,
    Copy, Check, Calendar, Info, Eraser, Undo2, FileSpreadsheet, ChevronRight, Pencil,
    Keyboard, ArrowDownToLine, Cloud, CloudOff, HardDrive, History, FilePlus, FileText,
} from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { projectsApi } from './utils/api';
import { useAuth } from './context/AuthContext';
import { Link } from 'react-router';
import { INPUT_DATE_ORDERS, processCSVData, REQUIRED_COLUMNS } from './utils/formatters';
import { applyColumnMapping, describeMapping, matchColumns, saveMatches } from './utils/columnMatching';
import ColumnMatcher from './components/fcr/ColumnMatcher';
import useBoxKeyboard, { ACTIVE_BOX_CLASSES } from './hooks/useBoxKeyboard';
import { useCommands, usePageCommands } from './context/commands';
import KeyboardHint from './components/command/KeyboardHint';
import { draftKeyFor, readDraft, writeDraft, clearDraft } from './utils/draftStorage';
import { findFcrTemplate, getFcrTemplates, STANDARD_TEMPLATE_NAME } from './utils/fcrTemplates';
import { checkRows } from './utils/dataChecks';
import DataCheckPanel from './components/fcr/DataCheckPanel';
import InvoiceReuseNote from './components/fcr/InvoiceReuseNote';
import PorcelainNote from './components/fcr/PorcelainNote';
import useSavedRecycled from './hooks/useSavedRecycled';
import usePorcelainTexts from './hooks/usePorcelainTexts';
import BoxTextEditor from './components/fcr/BoxTextEditor';
import { applyBoxEdit, countEditedBoxes } from './utils/boxEdits';

// Sample files users can download to see the expected format (served from Client/public/samples)
const SAMPLE_FILES = [
    { label: 'CSV', href: '/samples/FCR_Sample.csv' },
    { label: 'Excel', href: '/samples/FCR_Sample.xlsx' },
];

const isExcelFile = (file) => /\.(xlsx|xls)$/i.test(file.name);

// Excel date cell -> "YYYY-MM-DD" (the same text shape the CSV path produces)
const excelDateToString = (d) => {
    // Excel dates arrive as local midnight; +12h guards against serials that are a few seconds short
    const safe = new Date(d.getTime() + 12 * 60 * 60 * 1000);
    const mm = String(safe.getMonth() + 1).padStart(2, '0');
    const dd = String(safe.getDate()).padStart(2, '0');
    return `${safe.getFullYear()}-${mm}-${dd}`;
};

// Read the first sheet of an Excel workbook into { headers, rows } with string values
const readExcelFile = async (file) => {
    const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) return { headers: [], rows: [] };

    const headerRow = XLSX.utils.sheet_to_json(sheet, { header: 1, blankrows: false })[0] || [];
    const headers = headerRow.map((h) => String(h ?? '').trim()).filter(Boolean);

    const rows = XLSX.utils
        .sheet_to_json(sheet, { raw: true, defval: '', blankrows: false })
        .map((row) => {
            const clean = {};
            Object.entries(row).forEach(([key, value]) => {
                clean[String(key).trim()] = value instanceof Date ? excelDateToString(value) : String(value ?? '').trim();
            });
            return clean;
        })
        .filter((row) => Object.values(row).some((v) => v !== ''));

    return { headers, rows };
};

const DATE_ORDER_KEY = 'fcr-date-order';

const timeLabel = (ts) => new Date(ts).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

// Small "where is my work saved" indicator for the page toolbar
const SaveStatus = ({ hasData, linked, cloudDirty, syncState, onRetry }) => {
    if (!hasData) return null;
    let dot = 'bg-fg-subtle';
    let Icon = HardDrive;
    let text = 'Saved on this device';
    let title = 'Your draft is kept in this browser. Save it as a project to keep it in the cloud.';

    if (linked && cloudDirty) {
        dot = 'bg-warning';
        Icon = CloudOff;
        text = 'Unsaved changes';
        title = 'The data was processed again. Click Update to save it to the project.';
    } else if (linked && syncState === 'saving') {
        Icon = Cloud;
        text = 'Saving…';
        title = 'Saving to the cloud';
    } else if (linked && syncState === 'error') {
        dot = 'bg-danger';
        Icon = CloudOff;
        text = "Couldn't save";
        title = 'The last change could not be saved to the cloud. Your draft is still kept on this device.';
    } else if (linked) {
        dot = 'bg-success';
        Icon = Cloud;
        text = 'Saved';
        title = 'Every change is saved to the project automatically';
    }

    return (
        <span className="inline-flex items-center gap-2 text-[13px] text-fg-muted" title={title} role="status">
            <span className={`status-dot ${dot} ${syncState === 'saving' && linked ? 'animate-pulse' : ''}`} aria-hidden="true" />
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{text}</span>
            {linked && syncState === 'error' && (
                <button type="button" onClick={onRetry} className="btn btn-ghost btn-sm -my-1 h-7 px-2 text-fg">
                    Retry
                </button>
            )}
        </span>
    );
};

// The card of the step the user is on stands out in both themes
const CURRENT_CARD = 'border-accent/50 ring-1 ring-accent/30';

/** Number in a circle: blue when it is the step to do now, a green check when done, grey when later */
const StepBadge = ({ step, state }) => (
    <span
        className={`tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${
            state === 'current'
                ? 'bg-accent text-white dark:text-black'
                : state === 'done'
                    ? 'bg-success-soft text-success'
                    : 'border border-border-strong text-fg-subtle'
        }`}
        aria-hidden="true"
    >
        {state === 'done' ? <Check className="h-4 w-4" /> : step}
    </span>
);

const StepHeader = ({ id, step, state = 'todo', title, description, aside }) => (
    <div className="card-header flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
            <StepBadge step={step} state={state} />
            <div className="min-w-0">
                <h2 id={id} className={`heading-sm ${state === 'todo' ? 'text-fg-muted' : ''}`}>
                    <span className="sr-only">Step {step}{state === 'done' ? ' (done)' : state === 'current' ? ' (now)' : ''}: </span>
                    {title}
                </h2>
                {description && <p className="copy mt-0.5">{description}</p>}
            </div>
        </div>
        {aside}
    </div>
);

/** The three steps at the top of the page; click one to jump to it */
const FlowSteps = ({ stage, steps }) => (
    <nav aria-label="Steps" className="mb-8">
        <ol className="grid grid-cols-3 gap-2">
            {steps.map((s, i) => {
                const n = i + 1;
                const state = n === stage ? 'current' : n < stage ? 'done' : 'todo';
                return (
                    <li key={s.title}>
                        <a
                            href={`#${s.anchor}`}
                            onClick={(e) => {
                                e.preventDefault();
                                document.getElementById(s.anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            aria-current={state === 'current' ? 'step' : undefined}
                            className={`flex h-full flex-col items-start gap-2 rounded-lg border px-2.5 py-2.5 transition-colors sm:flex-row sm:items-center sm:gap-3 sm:px-3.5 sm:py-3 ${
                                state === 'current'
                                    ? 'border-accent/50 bg-accent-soft'
                                    : 'border-border bg-surface hover:border-border-strong'
                            }`}
                        >
                            <StepBadge step={n} state={state} />
                            <span className="w-full min-w-0">
                                <span className={`block text-[13px] font-medium sm:text-sm ${state === 'todo' ? 'text-fg-muted' : 'text-fg'}`}>
                                    {s.title}
                                </span>
                                <span className="hidden truncate text-[12px] text-fg-muted sm:block">{s.hint}</span>
                            </span>
                        </a>
                    </li>
                );
            })}
        </ol>
    </nav>
);

// "Dates in your file": how to read short dates like 05/01/2026, chosen before uploading
const DateOrderPicker = ({ value, onChange, dates, needsReprocess }) => {
    let hint = 'Excel date cells and 2026-01-15 are always read correctly.';
    if (dates && value === 'auto') {
        if (dates.detected === 'DMY' || dates.detected === 'MDY') {
            hint = `Detected in this file: ${dates.detected === 'DMY' ? 'day first' : 'month first'}.`;
        } else if (dates.detected === 'mixed') {
            hint = 'This file mixes both. Reading day first.';
        } else if (dates.hasShortDates) {
            hint = 'Couldn’t tell from this file. Reading day first; pick one if that’s wrong.';
        }
    }

    return (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
            <span id="fcr-date-order-label" className="text-[13px] font-medium text-fg">Dates in your file</span>
            <div className="segmented" role="group" aria-labelledby="fcr-date-order-label">
                {INPUT_DATE_ORDERS.map((o) => (
                    <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}>
                        {o.id === 'auto' ? 'Detect' : o.label}
                        {o.example && <span className="ml-1.5 font-mono text-[11px] font-normal text-fg-subtle">{o.example}</span>}
                    </button>
                ))}
            </div>
            <span className={`text-[12px] ${needsReprocess ? 'text-warning' : 'text-fg-subtle'}`} role="status">
                {needsReprocess ? 'Changed. Click Process data again to use it.' : hint}
            </span>
        </div>
    );
};

const FCRDraftGenerator = () => {
    // Team FCR formats from Settings > FCR format: Standard plus named templates
    const { organization, user } = useAuth();
    const fcrTemplates = useMemo(() => getFcrTemplates(organization), [organization]);
    // The format picked for the next "Process" (null = Standard)
    const [templateId, setTemplateId] = useState(null);
    // The format that made the current boxes: { id, name } (saved with the project)
    const [processedTemplate, setProcessedTemplate] = useState(null);
    const selectedTemplate = findFcrTemplate(fcrTemplates, templateId) || fcrTemplates[0];
    // Recycled PO list saved in the PO Processor: picks the porcelain line of each box
    const recycledPOs = useSavedRecycled();
    const { texts: porcelainTexts } = usePorcelainTexts();
    const [inputData, setInputData] = useState(null);
    // How short dates (05/01/2026) are written in the uploaded file. Kept on this device.
    const [dateOrder, setDateOrder] = useState(() => {
        try {
            const saved = localStorage.getItem(DATE_ORDER_KEY);
            return INPUT_DATE_ORDERS.some((o) => o.id === saved) ? saved : 'auto';
        } catch {
            return 'auto';
        }
    });
    // The date order the current boxes were processed with
    const [processedDateOrder, setProcessedDateOrder] = useState(null);
    // "Match your columns": the upload waiting for the user to confirm column matches
    const [columnMatch, setColumnMatch] = useState(null);
    // Columns of the loaded file that were matched under another name ([{ target, source }])
    const [matchedColumns, setMatchedColumns] = useState([]);
    const lastUpload = useRef(null);
    // The box whose text is being edited by hand (null = none)
    const [editingId, setEditingId] = useState(null);
    // Problems in the uploaded rows for the chosen format (blank cells, unreadable dates, duplicates)
    const dataCheck = useMemo(
        () => (inputData ? checkRows(inputData, selectedTemplate, { dateOrder }) : null),
        [inputData, selectedTemplate, dateOrder]
    );
    const [processedData, setProcessedData] = useState(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [logs, setLogs] = useState([]);
    const [copiedBoxes, setCopiedBoxes] = useState({});
    const [searchTerm, setSearchTerm] = useState('');
    const [currentFilter, setCurrentFilter] = useState('all');
    const [lastCopiedBoxId, setLastCopiedBoxId] = useState(null);
    const [projectName, setProjectName] = useState('');
    const [projectYear, setProjectYear] = useState(new Date().getFullYear().toString());
    const [isSaving, setIsSaving] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [savedProjects, setSavedProjects] = useState([]);
    const [currentProject, setCurrentProject] = useState(null);
    const [notification, setNotification] = useState(null);
    // Invoices in the uploaded sheet that are already in another saved project
    const [reusedInvoices, setReusedInvoices] = useState([]);
    const currentProjectId = currentProject?._id || null;

    useEffect(() => {
        const invoiceNos = [...new Set(
            (inputData || []).map((row) => String(row['Invoice No'] ?? '').trim()).filter(Boolean)
        )].slice(0, 5000);
        if (invoiceNos.length === 0) {
            setReusedInvoices([]);
            return undefined;
        }
        let cancelled = false;
        projectsApi
            .invoiceLookup(invoiceNos, currentProjectId)
            .then(({ matches }) => !cancelled && setReusedInvoices(matches || []))
            // Only a hint: if the check fails, say nothing
            .catch(() => !cancelled && setReusedInvoices([]));
        return () => {
            cancelled = true;
        };
    }, [inputData, currentProjectId]);
    const searchInputRef = useRef(null);
    // Presentation only: lets the upload zone show the selected file's name
    const fileInputRef = useRef(null);

    // ---- Auto-save --------------------------------------------------------
    // 1) The whole draft is kept in localStorage (per user) so a refresh never loses work.
    // 2) When the draft is linked to a saved project, copy status / name / year are saved
    //    to the server as they change. If the data was re-processed after linking, the
    //    cloud copy is out of date ("cloudDirty") until the user clicks Update.
    const draftKey = draftKeyFor(user?.id);
    const [fileName, setFileName] = useState(null);
    const [cloudDirty, setCloudDirty] = useState(false);
    const [syncState, setSyncState] = useState('idle'); // idle | saving | saved | error
    const [restoredAt, setRestoredAt] = useState(null);
    const [localSaveIssue, setLocalSaveIssue] = useState(null);
    const draftRestored = useRef(false);
    const pendingSyncs = useRef(0);


    // Notification system (SweetAlert-like)
    const showNotification = (message, type = 'info', duration = 5000) => {
        const id = Date.now();
        const newNotification = { id, message, type };
        setNotification(newNotification);

        setTimeout(() => {
            setNotification(null);
        }, duration);
    };

    const addLog = useCallback((message, type = 'info') => {
        const timestamp = new Date().toLocaleTimeString();
        setLogs(prev => [...prev, { message, type, timestamp }]);
    }, []);

    // Restore the saved draft once we know who the user is
    useEffect(() => {
        if (!draftKey || draftRestored.current) return;
        draftRestored.current = true;
        const draft = readDraft(draftKey);
        if (!draft) return;

        setInputData(draft.inputData || null);
        setProcessedData(draft.processedData || null);
        setCopiedBoxes(draft.copiedBoxes || {});
        setProjectName(draft.projectName || '');
        if (draft.projectYear) setProjectYear(draft.projectYear);
        setFileName(draft.fileName || null);
        setCurrentProject(draft.currentProject || null);
        setCloudDirty(Boolean(draft.cloudDirty));
        setTemplateId(draft.templateId || null);
        setProcessedTemplate(draft.processedTemplate || null);
        setRestoredAt(draft.savedAt || Date.now());
        addLog('Restored your draft from this device', 'success');

        // Linked project: the server is the source of truth for copy status (teammates may have copied)
        if (draft.currentProject?._id && !draft.cloudDirty) {
            projectsApi
                .getById(draft.currentProject._id)
                .then((full) => {
                    setCopiedBoxes(full.copiedBoxes || {});
                    setSyncState('saved');
                })
                .catch(() => {
                    // Project deleted or unreachable: keep the local copy, unlink it
                    setCurrentProject(null);
                    addLog('Saved project could not be reached; working from the local draft', 'error');
                });
        }
    }, [draftKey, addLog]);

    // Save the draft locally (debounced) whenever it changes
    useEffect(() => {
        if (!draftKey || !draftRestored.current) return undefined;
        const timer = setTimeout(() => {
            const result = writeDraft(draftKey, {
                inputData,
                processedData,
                copiedBoxes,
                projectName,
                projectYear,
                fileName,
                cloudDirty,
                templateId,
                processedTemplate,
                currentProject: currentProject
                    ? { _id: currentProject._id, name: currentProject.name, year: currentProject.year }
                    : null,
            });
            setLocalSaveIssue(
                result === 'failed'
                    ? 'This draft is too large to keep on this device. Save it as a project.'
                    : result === 'saved-without-source'
                        ? 'Draft saved without the original file rows (too large). Boxes and progress are kept.'
                        : null
            );
        }, 400);
        return () => clearTimeout(timer);
    }, [draftKey, inputData, processedData, copiedBoxes, projectName, projectYear, fileName, cloudDirty, templateId, processedTemplate, currentProject]);

    // A picked template that was deleted in Settings falls back to Standard
    useEffect(() => {
        if (organization && templateId && !findFcrTemplate(fcrTemplates, templateId)) setTemplateId(null);
    }, [organization, fcrTemplates, templateId]);

    // Which template made these boxes, as stored on the project
    const templateFields = () => ({
        fcrTemplateId: processedTemplate?.id || null,
        fcrTemplateName: processedTemplate?.id ? processedTemplate.name : null,
    });

    // Run a server write for the linked project and track its status
    const syncToCloud = async (write) => {
        pendingSyncs.current += 1;
        setSyncState('saving');
        try {
            await write();
            pendingSyncs.current -= 1;
            if (pendingSyncs.current === 0) setSyncState('saved');
        } catch (err) {
            pendingSyncs.current -= 1;
            setSyncState('error');
            addLog(`Auto-save failed: ${err.message}`, 'error');
        }
    };

    const canSyncToCloud = Boolean(currentProject?._id) && !cloudDirty;

    const syncCopyStatus = (boxId, isCopied) => {
        if (!canSyncToCloud) return;
        const projectId = currentProject._id;
        syncToCloud(() => projectsApi.updateCopyStatus(projectId, boxId, isCopied));
    };

    // Name / year edits on a linked project are saved after a short pause
    useEffect(() => {
        if (!currentProject?._id) return undefined;
        const name = projectName.trim();
        const year = parseInt(projectYear, 10);
        const changed = name !== currentProject.name || year !== Number(currentProject.year);
        if (!changed || !name || !(year >= 2000 && year <= 2099)) return undefined;

        const projectId = currentProject._id;
        const timer = setTimeout(() => {
            syncToCloud(async () => {
                const updated = await projectsApi.update(projectId, { name, year });
                setCurrentProject((prev) => (prev?._id === projectId ? { ...prev, name: updated.name, year: updated.year } : prev));
            });
        }, 800);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps -- syncToCloud is stable in behaviour
    }, [projectName, projectYear, currentProject?._id, currentProject?.name, currentProject?.year]);

    // Warn before leaving while a cloud save is still in flight
    useEffect(() => {
        if (syncState !== 'saving') return undefined;
        const onBeforeUnload = (e) => {
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [syncState]);

    // "New draft" button: confirm only when the current work would be lost
    const startNewDraft = () => {
        const unsaved = (processedData || inputData) && (!currentProject?._id || cloudDirty);
        if (unsaved && !window.confirm('This draft is not saved as a project. Start a new draft and discard it?')) return;
        discardDraft();
    };

    // Start over: forget the local draft and clear the page
    const discardDraft = () => {
        clearDraft(draftKey);
        setInputData(null);
        setProcessedData(null);
        setCopiedBoxes({});
        setProjectName('');
        setProjectYear(new Date().getFullYear().toString());
        setFileName(null);
        setCurrentProject(null);
        setCloudDirty(false);
        setProcessedTemplate(null);
        setProcessedDateOrder(null);
        setMatchedColumns([]);
        setColumnMatch(null);
        lastUpload.current = null;
        setEditingId(null);
        setSyncState('idle');
        setRestoredAt(null);
        setLastCopiedBoxId(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        addLog('Draft discarded', 'info');
        showNotification('Draft discarded', 'info', 2500);
    };



    // Load saved projects from MongoDB
    const loadProjects = async () => {
        try {
            setIsLoading(true);
            const data = await projectsApi.getAll({ limit: 6, sort: 'updatedAt', order: 'desc' });
            setSavedProjects(data.projects || []);
        } catch {
            addLog('Failed to load saved projects', 'error');
            showNotification('Failed to load saved projects', 'error');
        } finally {
            setIsLoading(false);
        }
    };

    // Save project to MongoDB
    const saveProjectToMongoDB = async () => {
        if (!processedData || !projectName.trim()) {
            const errorMsg = 'Please enter a project name and process data first';
            addLog(errorMsg, 'error');
            showNotification(errorMsg, 'error');
            return;
        }

        try {
            setIsSaving(true);
            const projectData = {
                name: projectName.trim(),
                year: parseInt(projectYear),
                processedData,
                copiedBoxes,
                ...templateFields(),
            };

            const savedProject = await projectsApi.create(projectData);
            setCurrentProject(savedProject);
            setCloudDirty(false);
            setSyncState('saved');
            const successMsg = `Project "${projectName}" (${projectYear}) saved successfully!`;
            addLog(successMsg, 'success');
            showNotification(successMsg, 'success');
            loadProjects();
        } catch (error) {
            const errorMsg = `Failed to save project: ${error.message}`;
            addLog(errorMsg, 'error');
            showNotification(errorMsg, 'error');
        } finally {
            setIsSaving(false);
        }
    };

    // Update project in MongoDB
    const updateProject = async () => {
        if (!currentProject) {
            await saveProjectToMongoDB();
            return;
        }

        try {
            setIsSaving(true);
            const updateData = {
                name: projectName.trim(),
                year: parseInt(projectYear),
                processedData,
                copiedBoxes,
                ...templateFields(),
            };

            const updatedProject = await projectsApi.update(currentProject._id, updateData);
            setCurrentProject(updatedProject);
            setCloudDirty(false);
            setSyncState('saved');
            const successMsg = `Project "${projectName}" (${projectYear}) updated successfully!`;
            addLog(successMsg, 'success');
            showNotification(successMsg, 'success');
            loadProjects();
        } catch (error) {
            const errorMsg = `Failed to update project: ${error.message}`;
            addLog(errorMsg, 'error');
            showNotification(errorMsg, 'error');
        } finally {
            setIsSaving(false);
        }
    };

    // Load projects on component mount
    useEffect(() => {
        loadProjects();
    }, []);

    const handleFileUpload = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        // Shared by the CSV and Excel paths: match the headers, then load the rows
        const acceptRows = (rows, headers) => {
            if (!rows || rows.length === 0) {
                throw new Error('No valid data found in file');
            }

            const raw = { fileName: file.name, headers, rows };
            const { mapping, how, needsReview } = matchColumns(headers);
            if (needsReview) {
                // Some columns are named differently: ask before loading
                setColumnMatch({ ...raw, mapping, how });
                addLog('Some columns are named differently. Check the matches.', 'info');
                return;
            }
            loadMatchedRows(raw, mapping);
        };

        try {
            setLogs([]);
            addLog(`Reading file: ${file.name}`);

            if (isExcelFile(file)) {
                try {
                    const { headers, rows } = await readExcelFile(file);
                    addLog(`Read Excel sheet with ${rows.length} rows`);
                    acceptRows(rows, headers);
                } catch (error) {
                    addLog(`Error: ${error.message}`, 'error');
                    showNotification(`Error: ${error.message}`, 'error');
                }
                return;
            }

            Papa.parse(file, {
                header: true,
                skipEmptyLines: true,
                dynamicTyping: false,
                delimiter: "",
                delimitersToGuess: [',', ';', '\t', '|'],
                complete: (results) => {
                    try {
                        acceptRows(results.data, results.meta.fields || []);
                    } catch (error) {
                        addLog(`Error: ${error.message}`, 'error');
                        showNotification(`Error: ${error.message}`, 'error');
                    }
                },
                error: (error) => {
                    const errorMsg = `Failed to parse file: ${error.message}`;
                    addLog(errorMsg, 'error');
                    showNotification(errorMsg, 'error');
                }
            });

        } catch (error) {
            const errorMsg = `Error loading file: ${error.message}`;
            addLog(errorMsg, 'error');
            showNotification(errorMsg, 'error');
        }
    };

    // Save a hand edit to one box (text = null restores the generated text).
    // A linked, up-to-date project is saved on the server first, so a failed save shows in the editor.
    const saveBoxEdit = async (item, text) => {
        if (canSyncToCloud) {
            const projectId = currentProject._id;
            setSyncState('saving');
            try {
                await projectsApi.updateBox(projectId, item.id, text === null ? { restore: true } : { text });
                setSyncState('saved');
            } catch (err) {
                setSyncState('error');
                throw err;
            }
        }
        setProcessedData((prev) => prev.map((b) => (b.id === item.id ? applyBoxEdit(b, text) : b)));
        setEditingId(null);
        const msg = text === null ? `Box ${item.index}: original text restored` : `Box ${item.index} edited`;
        addLog(msg, 'success');
        showNotification(msg, 'success', 2000);
    };

    const removeEmptyRows = () => {
        if (!dataCheck?.emptyRows.length) return;
        const drop = new Set(dataCheck.emptyRows);
        const count = drop.size;
        setInputData((rows) => rows.filter((_, i) => !drop.has(i)));
        addLog(`Removed ${count} empty ${count === 1 ? 'row' : 'rows'}`, 'success');
        showNotification(`Removed ${count} empty ${count === 1 ? 'row' : 'rows'}`, 'success', 2500);
    };

    // Load uploaded rows once every required column is matched to a column in the file
    const loadMatchedRows = (raw, mapping) => {
        const rows = applyColumnMapping(raw.rows, mapping);
        lastUpload.current = { ...raw, mapping };
        setColumnMatch(null);
        setMatchedColumns(describeMapping(mapping));
        addLog(`Successfully loaded ${rows.length} records`);
        showNotification(`Successfully loaded ${rows.length} records`, 'success');
        setInputData(rows);
        setFileName(raw.fileName);

        // Auto-set project name from filename if not already set
        if (!projectName) {
            setProjectName(raw.fileName.replace(/\.[^/.]+$/, ''));
        }
    };

    const confirmColumnMatch = (mapping, remember) => {
        if (remember) saveMatches(mapping);
        loadMatchedRows(columnMatch, mapping);
    };

    const cancelColumnMatch = () => {
        setColumnMatch(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        addLog('Upload cancelled', 'info');
    };

    // Re-open the matcher for the file that is loaded now
    const changeColumnMatch = () => {
        const raw = lastUpload.current;
        if (!raw) return;
        const { how } = matchColumns(raw.headers);
        setColumnMatch({ ...raw, how: Object.fromEntries(Object.entries(how).map(([k, v]) => [k, v === 'exact' ? 'exact' : 'suggested'])) });
    };

    const processData = () => {
        if (!inputData) {
            const errorMsg = 'Please upload a data file first';
            addLog(errorMsg, 'error');
            showNotification(errorMsg, 'error');
            return;
        }

        // Processing makes the text again from the file, so hand edits would be lost
        const editedCount = countEditedBoxes(processedData);
        if (
            editedCount > 0 &&
            !window.confirm(
                `${editedCount} ${editedCount === 1 ? 'box was' : 'boxes were'} edited by hand. Processing again replaces ${editedCount === 1 ? 'it' : 'them'} with text from the file. Continue?`
            )
        ) {
            return;
        }

        setIsProcessing(true);
        setEditingId(null);
        addLog('Starting FCR data processing');

        try {
            const processed = processCSVData(inputData, selectedTemplate, { dateOrder, recycledPOs, porcelainTexts });
            setProcessedDateOrder(dateOrder);
            setProcessedData(processed);
            setProcessedTemplate({ id: selectedTemplate.id, name: selectedTemplate.name });
            setRestoredAt(null);
            // A linked project now has different data than the server: hold cloud saves until Update
            if (currentProject) setCloudDirty(true);
            // Take the user straight to the boxes (step 3) once they are drawn
            setTimeout(() => {
                document.getElementById('step-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 80);
            const successMsg = `Processed ${processed.length} records with the “${selectedTemplate.name}” format`;
            addLog(successMsg, 'success');
            showNotification(successMsg, 'success');
            addLog('Processing completed successfully', 'success');

        } catch (error) {
            const errorMsg = `Processing failed: ${error.message}`;
            addLog(errorMsg, 'error');
            showNotification(errorMsg, 'error');
        } finally {
            setIsProcessing(false);
        }
    };

    const copyToClipboard = async (boxId, content) => {
        try {
            await navigator.clipboard.writeText(content);
            setCopiedBoxes(prev => ({ ...prev, [boxId]: true }));
            setLastCopiedBoxId(boxId);
            syncCopyStatus(boxId, true);
            addLog('Box content copied to clipboard!', 'success');
            showNotification('Content copied to clipboard!', 'success', 2000);
        } catch {
            const errorMsg = 'Failed to copy to clipboard';
            addLog(errorMsg, 'error');
            showNotification(errorMsg, 'error');
        }
    };

    const undoCopy = (boxId) => {
        setCopiedBoxes(prev => {
            const updated = { ...prev };
            delete updated[boxId];
            return updated;
        });

        if (lastCopiedBoxId === boxId) {
            setLastCopiedBoxId(null);
        }
        syncCopyStatus(boxId, false);

        addLog('Copied status removed!', 'success');
        showNotification('Copied status removed!', 'success', 2000);
    };

    const undoLastCopy = () => {
        if (lastCopiedBoxId && copiedBoxes[lastCopiedBoxId]) {
            undoCopy(lastCopiedBoxId);
            addLog('Last copy action undone!', 'success');
            showNotification('Last copy action undone!', 'success', 2000);
        } else {
            const errorMsg = 'No recent copy action to undo!';
            addLog(errorMsg, 'error');
            showNotification(errorMsg, 'error');
        }
    };

    const resetAllCopied = () => {
        setCopiedBoxes({});
        setLastCopiedBoxId(null);
        if (canSyncToCloud) {
            const projectId = currentProject._id;
            syncToCloud(() => projectsApi.update(projectId, { copiedBoxes: {} }));
        }
        addLog('All copied status has been reset!', 'success');
        showNotification('All copied status has been reset!', 'success');
    };

    const getFilteredData = () => {
        if (!processedData) return [];

        let filtered = processedData;

        // Apply search filter
        if (searchTerm) {
            filtered = filtered.filter(item =>
                item.invoiceNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
                item.description.toLowerCase().includes(searchTerm.toLowerCase())
            );
        }

        // Apply copy status filter
        if (currentFilter === 'copied') {
            filtered = filtered.filter(item => copiedBoxes[item.id]);
        } else if (currentFilter === 'not-copied') {
            filtered = filtered.filter(item => !copiedBoxes[item.id]);
        }

        return filtered;
    };

    // Improved Export to DOC with better formatting
    const exportToDOC = () => {
        if (!processedData) return;

        const filteredData = getFilteredData();
        const copiedCount = filteredData.filter(item => copiedBoxes[item.id]).length;

        const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>FCR Export - ${projectName} ${projectYear}</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body {
            font-family: 'Arial', sans-serif;
            line-height: 1.6;
            color: #333;
            background: #f8f9fa;
            padding: 20px;
        }
        
        .container {
            max-width: 1200px;
            margin: 0 auto;
        }
        
        .header {
            background: white;
            border-radius: 15px;
            padding: 30px;
            margin-bottom: 30px;
            text-align: center;
            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
        }
        
        .header h1 {
            color: #2563eb;
            font-size: 2.5rem;
            margin-bottom: 10px;
        }
        
        .header p {
            color: #6b7280;
            font-size: 1.1rem;
            margin-bottom: 5px;
        }
        
        .stats {
            display: flex;
            justify-content: center;
            gap: 40px;
            margin: 20px 0;
        }
        
        .stat-item {
            text-align: center;
        }
        
        .stat-number {
            font-size: 2rem;
            font-weight: bold;
            color: #059669;
        }
        
        .stat-label {
            font-size: 0.9rem;
            color: #6b7280;
        }
        
        .progress-bar {
            width: 100%;
            height: 12px;
            background: #e5e7eb;
            border-radius: 6px;
            overflow: hidden;
            margin: 20px 0;
        }
        
        .progress-fill {
            height: 100%;
            background: linear-gradient(90deg, #10b981, #059669);
            transition: width 0.3s ease;
        }
        
        .boxes-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
            gap: 20px;
        }
        
        .fcr-box {
            background: white;
            border: 2px solid #e5e7eb;
            border-radius: 12px;
            padding: 25px;
            position: relative;
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
            transition: all 0.3s ease;
        }
        
        .fcr-box.copied {
            border-color: #fbbf24;
            background: #fffbeb;
        }
        
        .box-number {
            position: absolute;
            top: -12px;
            left: -12px;
            width: 32px;
            height: 32px;
            background: #1f2937;
            color: white;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-weight: bold;
            font-size: 0.9rem;
        }
        
        .copied-badge {
            position: absolute;
            top: -8px;
            right: -8px;
            background: #10b981;
            color: white;
            font-size: 0.75rem;
            font-weight: bold;
            padding: 4px 8px;
            border-radius: 12px;
        }
        
        .box-header {
            border-bottom: 2px solid #1f2937;
            padding-bottom: 10px;
            margin-bottom: 20px;
        }
        
        .box-header h3 {
            font-size: 1.2rem;
            font-weight: bold;
        }
        
        .box-content {
            font-family: 'Courier New', monospace;
            font-size: 0.9rem;
            line-height: 1.5;
            white-space: pre-line;
            color: #374151;
        }
        
        .footer {
            margin-top: 40px;
            text-align: center;
            color: #6b7280;
            font-size: 0.9rem;
            padding: 20px;
            background: white;
            border-radius: 10px;
            box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
        }
        
        @media print {
            body {
                background: white;
                padding: 0;
            }
            
            .fcr-box {
                page-break-inside: avoid;
                margin-bottom: 20px;
            }
            
            .header {
                page-break-after: avoid;
            }
        }
        
        @media (max-width: 768px) {
            .stats {
                flex-direction: column;
                gap: 20px;
            }
            
            .boxes-grid {
                grid-template-columns: 1fr;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>FCR Export Report</h1>
            <p><strong>${projectName} - ${projectYear}</strong></p>
            <p>Generated on: ${new Date().toLocaleString()}</p>
            
            <div class="stats">
                <div class="stat-item">
                    <div class="stat-number">${filteredData.length}</div>
                    <div class="stat-label">Total Boxes</div>
                </div>
                <div class="stat-item">
                    <div class="stat-number">${copiedCount}</div>
                    <div class="stat-label">Completed</div>
                </div>
                <div class="stat-item">
                    <div class="stat-number">${filteredData.length - copiedCount}</div>
                    <div class="stat-label">Remaining</div>
                </div>
            </div>
            
            <div class="progress-bar">
                <div class="progress-fill" style="width: ${((copiedCount / filteredData.length) * 100).toFixed(1)}%"></div>
            </div>
            <p><strong>Progress: ${((copiedCount / filteredData.length) * 100).toFixed(1)}% Complete</strong></p>
        </div>
        
        <div class="boxes-grid">
            ${filteredData.map((item) => `
                <div class="fcr-box ${copiedBoxes[item.id] ? 'copied' : ''}">
                    <div class="box-number">${item.index}</div>
                    ${copiedBoxes[item.id] ? '<div class="copied-badge">✓ COMPLETED</div>' : ''}
                    
                    <div class="box-header">
                        <h3>Invoice No.: ${item.invoiceNo}</h3>
                    </div>
                    
                    <div class="box-content">${item.formattedText}</div>
                </div>
            `).join('')}
        </div>
        
        <div class="footer">
            <p><strong>FCR Draft Generator</strong> by Mahabubul Alam Arif | GitHub: arif547</p>
            <p>Export completed at ${new Date().toLocaleString()}</p>
            <p>Total Records: ${filteredData.length} | Completed: ${copiedCount} | Progress: ${((copiedCount / filteredData.length) * 100).toFixed(1)}%</p>
        </div>
    </div>
</body>
</html>`;

        const blob = new Blob([htmlContent], {
            type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        });
        const link = document.createElement('a');
        const url = URL.createObjectURL(blob);
        link.setAttribute('href', url);
        link.setAttribute('download', `FCR_${projectName.replace(/[^a-z0-9]/gi, '_')}_${projectYear}_${new Date().toISOString().split('T')[0]}.doc`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        addLog('FCR data exported to DOC file successfully!', 'success');
        showNotification('FCR data exported successfully!', 'success');
    };

    const copiedCount = Object.keys(copiedBoxes).length;
    const totalCount = processedData?.length || 0;
    const progressPercent = totalCount > 0 ? (copiedCount / totalCount) * 100 : 0;
    const filteredData = getFilteredData();
    const isComplete = totalCount > 0 && copiedCount === totalCount;
    const selectedFileName = inputData ? fileName : null;

    // Keyboard workflow: Enter copies the selected box and moves to the next uncopied one
    const { openHelp, menuOpen, helpOpen } = useCommands();
    const keyboard = useBoxKeyboard({
        items: filteredData,
        isCopied: (id) => Boolean(copiedBoxes[id]),
        onCopy: (item) => copyToClipboard(item.id, item.formattedText),
        onUncopy: (item) => undoCopy(item.id),
        onFilter: setCurrentFilter,
        searchRef: searchInputRef,
        onAllCopied: () => showNotification('Every box is copied', 'success', 2500),
        onEdit: (item) => setEditingId(item.id),
        enabled: Boolean(processedData) && !menuOpen && !helpOpen,
    });

    usePageCommands(
        processedData
            ? [
                  { id: 'copy-next', label: 'Copy next box', icon: Copy, shortcut: ['Enter'], run: keyboard.copyActiveAndAdvance },
                  { id: 'next-uncopied', label: 'Jump to next uncopied box', icon: ArrowDownToLine, shortcut: ['N'], run: keyboard.jumpToNextUncopied },
                  { id: 'search-boxes', label: 'Search boxes', icon: Search, shortcut: ['/'], run: () => searchInputRef.current?.focus() },
                  { id: 'filter-all', label: 'Show all boxes', shortcut: ['1'], keywords: 'filter', run: () => setCurrentFilter('all') },
                  { id: 'filter-copied', label: 'Show copied boxes', shortcut: ['2'], keywords: 'filter', run: () => setCurrentFilter('copied') },
                  { id: 'filter-not', label: 'Show boxes not copied yet', shortcut: ['3'], keywords: 'filter remaining', run: () => setCurrentFilter('not-copied') },
                  { id: 'export-doc', label: 'Export boxes as .doc', icon: Download, keywords: 'download word', run: exportToDOC },
                  { id: 'undo-last', label: 'Undo last copy', icon: Undo2, run: undoLastCopy },
                  { id: 'new-draft', label: 'Start a new draft', icon: FilePlus, keywords: 'clear discard reset', run: startNewDraft },
              ]
            : [
                  { id: 'upload-file', label: 'Upload a CSV or Excel file', icon: Upload, keywords: 'choose file', run: () => fileInputRef.current?.click() },
              ]
    );

    // Which step the user is on: 1 upload, 2 process, 3 copy & save
    const stage = processedData ? 3 : inputData ? 2 : 1;

    const recentProjects = (title, subtitle) =>
        savedProjects.length > 0 && (
            <section className="card mb-6 overflow-hidden" aria-label={title}>
                <div className="flex items-center justify-between gap-3 px-5 py-3">
                    <div>
                        <h2 className="text-sm font-medium tracking-normal text-fg">{title}</h2>
                        <p className="text-[12px] text-fg-muted">{subtitle}</p>
                    </div>
                    {isLoading && <span className="spinner" role="status" aria-label="Loading projects" />}
                </div>
                <ul className="max-h-72 divide-y divide-border overflow-y-auto border-t border-border">
                                {savedProjects
                                    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
                                    .slice(0, 6)
                                    .map((project) => {
                                        const isActive = currentProject?._id === project._id;
                                        const projectTotal = project.totalBoxes || 0;
                                        const projectCopied = project.copiedCount || 0;
                                        const projectPercent = projectTotal > 0 ? (projectCopied / projectTotal) * 100 : 0;

                                        return (
                                            <li
                                                key={project._id}
                                                className={`flex items-center gap-4 px-5 py-3 transition-colors hover:bg-bg-subtle ${isActive ? 'bg-bg-subtle' : ''}`}
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <p className="flex items-center gap-2 text-sm font-medium text-fg">
                                                        <span className="truncate">{project.name}</span>
                                                        <span className="tabular font-mono text-xs font-normal text-fg-subtle">{project.year}</span>
                                                        {isActive && <span className="badge badge-outline">Current</span>}
                                                    </p>
                                                    <p className="text-xs text-fg-subtle">
                                                        Updated {new Date(project.updatedAt).toLocaleDateString()}
                                                    </p>
                                                </div>

                                                {projectTotal > 0 && (
                                                    <div className="hidden w-36 sm:block">
                                                        <p className="tabular mb-1 text-right font-mono text-[11px] text-fg-muted">
                                                            {projectCopied} / {projectTotal}
                                                        </p>
                                                        <div className={`progress ${projectCopied >= projectTotal ? 'progress-success' : ''}`}>
                                                            <span style={{ width: `${Math.min(projectPercent, 100)}%` }} />
                                                        </div>
                                                    </div>
                                                )}

                                                <button
                                                    type="button"
                                                    className="btn btn-ghost btn-sm"
                                                    aria-label={`Load project ${project.name} (${project.year})`}
                                                    onClick={async () => {
                                                        // The list endpoint omits processedData/copiedBoxes, so fetch the full project
                                                        try {
                                                            const full = await projectsApi.getById(project._id);
                                                            setCurrentProject(full);
                                                            setCloudDirty(false);
                                                            setSyncState('saved');
                                                            setRestoredAt(null);
                                                            // The loaded project replaces any uploaded file
                                                            setInputData(null);
                                                            setProcessedDateOrder(null);
                                                            setMatchedColumns([]);
                                                            setColumnMatch(null);
                                                            lastUpload.current = null;
                                                            setEditingId(null);
                                                            setFileName(null);
                                                            setProjectName(full.name);
                                                            setProjectYear(full.year.toString());
                                                            setProcessedTemplate({
                                                                id: full.fcrTemplateId || null,
                                                                name: full.fcrTemplateName || STANDARD_TEMPLATE_NAME,
                                                            });
                                                            // Re-processing this project uses its template again, if it still exists
                                                            setTemplateId(
                                                                findFcrTemplate(fcrTemplates, full.fcrTemplateId) ? full.fcrTemplateId || null : null
                                                            );
                                                            if (full.processedData) {
                                                                setProcessedData(full.processedData);
                                                                setCopiedBoxes(full.copiedBoxes || {});
                                                                addLog(`Loaded project: ${full.name} (${full.year}) with ${full.processedData.length} boxes`, 'success');
                                                                showNotification(`Loaded project: ${full.name} (${full.year})`, 'success');
                                                            }
                                                        } catch (err) {
                                                            showNotification(`Failed to load project: ${err.message}`, 'error');
                                                        }
                                                    }}
                                                >
                                                    Load
                                                    <ChevronRight />
                                                </button>
                                            </li>
                                        );
                                    })}
                            </ul>
            </section>
        );

    const saveRow = (
        <div className="border-b border-border bg-bg-subtle px-5 py-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_9rem_auto] md:items-end">
                <div>
                    <label htmlFor="fcr-project-name" className="field-label">Project name</label>
                    <input
                        id="fcr-project-name"
                        type="text"
                        value={projectName}
                        onChange={(e) => setProjectName(e.target.value)}
                        placeholder="For example: March shipments"
                        className="input"
                    />
                </div>
                <div>
                    <label htmlFor="fcr-project-year" className="field-label">Year</label>
                    <div className="relative">
                        <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
                        <input
                            id="fcr-project-year"
                            type="number"
                            value={projectYear}
                            onChange={(e) => setProjectYear(e.target.value)}
                            min="2000"
                            max="2099"
                            className="input input-with-icon tabular font-mono"
                        />
                    </div>
                </div>
                <button
                    type="button"
                    onClick={updateProject}
                    disabled={isSaving}
                    className={`btn w-full md:w-auto ${currentProject && !cloudDirty ? 'btn-secondary' : 'btn-primary'}`}
                >
                    {isSaving ? (
                        <>
                            <Loader className="animate-spin" />
                            Saving...
                        </>
                    ) : currentProject ? (
                        <>
                            <Save />
                            Update project
                        </>
                    ) : (
                        <>
                            <Database />
                            Save project
                        </>
                    )}
                </button>
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-[12px] text-fg-muted">
                {currentProject ? (
                    <>
                        <CheckCircle className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
                        Saved as <span className="font-medium text-fg">{currentProject.name} ({currentProject.year})</span>
                        {cloudDirty ? ' · press Update project to save the new boxes' : ' · copy progress syncs on its own'}
                    </>
                ) : (
                    <>
                        <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Not saved yet: your work is kept on this device only until you save it as a project.
                    </>
                )}
            </p>
        </div>
    );

    return (
        <div className="pb-20">
            {/* Notification (toast) */}
            {notification && (
                <div
                    role={notification.type === 'error' ? 'alert' : 'status'}
                    className="toast animate-in fixed bottom-6 right-4 z-50 w-[min(24rem,calc(100vw-2rem))] items-start"
                >
                    {notification.type === 'success' && <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />}
                    {notification.type === 'error' && <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-danger" aria-hidden="true" />}
                    {notification.type === 'info' && <Info className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />}
                    <span className="flex-1 text-[13px] leading-5">{notification.message}</span>
                    <button
                        type="button"
                        onClick={() => setNotification(null)}
                        className="btn btn-ghost btn-icon btn-sm -my-1.5 -mr-2"
                        aria-label="Dismiss notification"
                        title="Dismiss"
                    >
                        <X />
                    </button>
                </div>
            )}

            {/* Progress indicator */}
            {totalCount > 0 && (
                <div className="tabular fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1.5 font-mono text-xs text-fg shadow-lg">
                    <span className={`status-dot ${isComplete ? 'bg-success' : 'bg-fg'}`} aria-hidden="true" />
                    Progress: {copiedCount} / {totalCount} ({progressPercent.toFixed(1)}%)
                </div>
            )}

            {/* Shortcut hint (copy feedback comes from the notification toast) */}
            {filteredData.length > 0 && !notification && <KeyboardHint toast={null} />}

            {/* Progress bar */}
            <div className="fixed bottom-0 left-0 z-30 h-0.5 w-full bg-muted" aria-hidden="true">
                <div
                    className={`h-full transition-all duration-300 ${isComplete ? 'bg-success' : 'bg-fg'}`}
                    style={{ width: `${progressPercent}%` }}
                />
            </div>

            <div className="container-page py-10">
                {/* Page header */}
                <header className="animate-in mb-10 flex flex-col gap-6 border-b border-border pb-8 md:flex-row md:items-end md:justify-between">
                    <div>
                        <p className="label-mono mb-3">FCR Draft</p>
                        <h1 className="heading-lg mb-2">FCR Draft Generator</h1>
                        <p className="copy max-w-xl">
                            Upload a shipment CSV, process it into formatted FCR entries and copy them one by one.
                            Progress is saved with your project.
                        </p>
                        <p className="mt-2 text-xs text-fg-subtle">by Mahabubul Alam Arif | GitHub: arif547</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Project actions">
                        <span className="mr-2">
                            <SaveStatus
                                hasData={Boolean(processedData)}
                                linked={Boolean(currentProject?._id)}
                                cloudDirty={cloudDirty}
                                syncState={syncState}
                                onRetry={updateProject}
                            />
                        </span>
                        <button
                            type="button"
                            onClick={startNewDraft}
                            disabled={!processedData && !inputData && !projectName}
                            className="btn btn-ghost btn-icon btn-sm"
                            aria-label="Start a new draft"
                            title="New draft"
                        >
                            <FilePlus />
                        </button>
                        {/* Copy tools only make sense once there are boxes */}
                        {processedData && (
                            <>
                            <button
                                type="button"
                                onClick={undoLastCopy}
                                className="btn btn-ghost btn-icon btn-sm"
                                aria-label="Undo last copy"
                                title="Undo Last Copy"
                            >
                                <RotateCcw />
                            </button>
                            <button
                                type="button"
                                onClick={resetAllCopied}
                                className="btn btn-ghost btn-icon btn-sm"
                                aria-label="Reset all copied status"
                                title="Reset All"
                            >
                                <Eraser />
                            </button>
                            <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
                            <button
                                type="button"
                                onClick={exportToDOC}
                                disabled={!processedData}
                                className="btn btn-secondary btn-sm"
                                title="Export to DOC"
                            >
                                <Download />
                                Export .doc
                            </button>
                            <button
                                type="button"
                                onClick={updateProject}
                                disabled={isSaving}
                                className="btn btn-secondary btn-sm"
                                title="Save to MongoDB"
                            >
                                {isSaving ? <Loader className="animate-spin" /> : <Database />}
                                Save
                            </button>
                            </>
                        )}
                    </div>
                </header>

                {/* Restored draft / local storage notices */}
                {restoredAt && (processedData || inputData) && (
                    <div className="note animate-in mb-6 items-center" role="status">
                        <History aria-hidden="true" />
                        <span className="flex-1">
                            Restored your draft from {timeLabel(restoredAt)}
                            {currentProject?.name ? <> · linked to <span className="font-medium">{currentProject.name}</span></> : ' · not saved as a project yet'}.
                        </span>
                        <button type="button" onClick={() => setRestoredAt(null)} className="btn btn-ghost btn-sm">
                            Keep
                        </button>
                        <button type="button" onClick={discardDraft} className="btn btn-secondary btn-sm">
                            Discard draft
                        </button>
                    </div>
                )}
                {localSaveIssue && (
                    <div className="note note-warning mb-6" role="alert">
                        <AlertCircle aria-hidden="true" />
                        <span>{localSaveIssue}</span>
                    </div>
                )}

                {/* Where you are: 1 upload → 2 process → 3 copy & save */}
                <FlowSteps
                    stage={stage}
                    steps={[
                        {
                            title: 'Upload sheet',
                            hint: inputData
                                ? `${inputData.length} rows · ${fileName || 'file'}`
                                : processedData
                                    ? 'From the saved project'
                                    : 'CSV or Excel file',
                            anchor: 'step-upload',
                        },
                        {
                            title: 'Process',
                            hint: processedData
                                ? `${processedData.length} boxes made`
                                : inputData
                                    ? 'Ready: press Process data'
                                    : 'After the upload',
                            anchor: 'step-process',
                        },
                        {
                            title: 'Copy & save',
                            hint: processedData
                                ? `${copiedCount} of ${totalCount} copied${currentProject ? '' : ' · not saved yet'}`
                                : 'Copy each box, save the project',
                            anchor: 'step-review',
                        },
                    ]}
                />

                {/* Starting fresh: offer the saved projects first */}
                {stage === 1 && recentProjects('Continue a saved project', 'Or upload a new sheet below.')}

                {/* Step 1 — Upload */}
                <section id="step-upload" className={`card mb-6 scroll-mt-24 ${stage === 1 ? CURRENT_CARD : ''}`} aria-labelledby="fcr-step-upload">
                    <StepHeader
                        id="fcr-step-upload"
                        step="1"
                        state={stage === 1 ? 'current' : 'done'}
                        title="Upload your sheet"
                        description="Your shipment sheet as CSV or Excel. Not sure about the format? Download a sample."
                    />

                    <div className="p-5">
                        {columnMatch && (
                            <ColumnMatcher
                                key={columnMatch.fileName + columnMatch.headers.join('|')}
                                fileName={columnMatch.fileName}
                                headers={columnMatch.headers}
                                rows={columnMatch.rows}
                                initialMapping={columnMatch.mapping}
                                how={columnMatch.how}
                                onConfirm={confirmColumnMatch}
                                onCancel={cancelColumnMatch}
                            />
                        )}
                        <div className={columnMatch ? 'hidden' : undefined}>
                        <label
                            htmlFor="fcr-file-input"
                            className={`relative flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors has-[input:focus-visible]:shadow-[var(--ring)] ${
                                inputData
                                    ? 'border-border-strong bg-bg-subtle hover:border-fg has-[input:focus-visible]:border-fg'
                                    : 'border-accent/50 bg-accent-soft hover:border-accent has-[input:focus-visible]:border-accent'
                            }`}
                        >
                            {/* Transparent native input covers the zone so click and drag-and-drop both work */}
                            <input
                                id="fcr-file-input"
                                ref={fileInputRef}
                                type="file"
                                accept=".csv,.xlsx,.xls"
                                onChange={handleFileUpload}
                                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 file:cursor-pointer"
                            />
                            <span
                                className={`mb-4 flex h-10 w-10 items-center justify-center rounded-full shadow-sm ${
                                    inputData ? 'border border-border bg-surface text-fg' : 'bg-accent text-white dark:text-black'
                                }`}
                                aria-hidden="true"
                            >
                                {inputData ? <FileSpreadsheet className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
                            </span>
                            <span className="max-w-full truncate text-sm font-medium text-fg">
                                {selectedFileName || 'Click to upload or drag and drop'}
                            </span>
                            <span className="mt-1 text-[13px] text-fg-muted">
                                {inputData ? 'Choose another file to replace it' : 'CSV or Excel (.csv, .xlsx, .xls)'}
                            </span>
                            {inputData && (
                                <span className="badge badge-green mt-4">
                                    <Check aria-hidden="true" />
                                    <span className="tabular">{inputData.length}</span> records loaded
                                </span>
                            )}
                        </label>
                        </div>

                        {!columnMatch && inputData && matchedColumns.length > 0 && (
                            <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-fg-muted">
                                <span>Matched columns:</span>
                                {matchedColumns.map(({ target, source }) => (
                                    <span key={target} className="font-mono text-[11px]">
                                        {source === '__empty__' ? <span className="text-fg-subtle">(empty)</span> : source} → {target}
                                    </span>
                                ))}
                                {lastUpload.current && (
                                    <button type="button" onClick={changeColumnMatch} className="text-fg underline-offset-4 hover:underline">
                                        Change
                                    </button>
                                )}
                            </p>
                        )}

                        <div className="mt-4 flex flex-wrap items-center gap-2 text-[13px] text-fg-muted">
                            <span>Sample file:</span>
                            {SAMPLE_FILES.map((f) => (
                                <a key={f.label} href={f.href} download className="btn btn-secondary btn-sm">
                                    <Download aria-hidden="true" />
                                    {f.label}
                                </a>
                            ))}
                            <span className="text-fg-subtle">— fill it in with your data and upload it here.</span>
                        </div>

                        <details className="group mt-4 text-[13px] text-fg-muted">
                            <summary className="inline-flex cursor-pointer items-center gap-1 select-none hover:text-fg">
                                <ChevronRight className="h-3.5 w-3.5 transition-transform group-open:rotate-90" aria-hidden="true" />
                                Required columns
                            </summary>
                            <ul className="mt-3 flex flex-wrap gap-1.5">
                                {REQUIRED_COLUMNS.map((col) => (
                                    <li key={col} className="badge badge-outline font-mono text-[11px] font-normal">{col}</li>
                                ))}
                            </ul>
                        </details>

                        {dataCheck && !columnMatch && (
                            <DataCheckPanel
                                key={`${fileName}-${inputData.length}`}
                                result={dataCheck}
                                rowCount={inputData.length}
                                formatName={selectedTemplate.name}
                                onRemoveEmptyRows={removeEmptyRows}
                            />
                        )}
                        {inputData && !columnMatch && reusedInvoices.length > 0 && (
                            <InvoiceReuseNote matches={reusedInvoices} />
                        )}
                    </div>
                </section>

                {/* Step 2 — Process */}
                <section id="step-process" className={`card mb-6 scroll-mt-24 ${stage === 2 ? CURRENT_CARD : ''}`} aria-labelledby="fcr-step-process">
                    <StepHeader
                        id="fcr-step-process"
                        step="2"
                        state={stage === 2 ? 'current' : stage > 2 ? 'done' : 'todo'}
                        title="Process"
                        description={
                            inputData
                                ? 'Check the date order and format, then make the FCR boxes.'
                                : processedData
                                    ? 'These boxes come from the saved project. Upload the sheet again to process it anew.'
                                    : 'Upload a sheet first.'
                        }
                    />

                    {inputData && (
                        <div className="space-y-1 px-5 pt-5">
                            <DateOrderPicker
                            value={dateOrder}
                            onChange={(id) => {
                                setDateOrder(id);
                                try {
                                    localStorage.setItem(DATE_ORDER_KEY, id);
                                } catch {
                                    /* ignore */
                                }
                            }}
                            dates={dataCheck?.dates}
                            needsReprocess={Boolean(processedData && inputData && processedDateOrder && processedDateOrder !== dateOrder)}
                        />
                            {inputData && !columnMatch && (
                            <PorcelainNote
                                rows={inputData}
                                format={selectedTemplate}
                                recycled={recycledPOs}
                                settingsLink={`/settings?tab=format${selectedTemplate.id ? `&template=${selectedTemplate.id}` : ''}`}
                            />
                        )}
                        </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 p-5">
                        <div className="flex items-center gap-2 text-[13px] text-fg-muted">
                            {fcrTemplates.length > 1 ? (
                                <>
                                    <label htmlFor="fcr-template-picker">Format</label>
                                    <select
                                        id="fcr-template-picker"
                                        value={selectedTemplate.id ?? ''}
                                        onChange={(e) => setTemplateId(e.target.value || null)}
                                        className="input h-8 w-auto max-w-[12rem] py-0 text-[13px]"
                                    >
                                        {fcrTemplates.map((t) => (
                                            <option key={t.id ?? 'standard'} value={t.id ?? ''}>{t.name}</option>
                                        ))}
                                    </select>
                                </>
                            ) : (
                                <span>{STANDARD_TEMPLATE_NAME} format</span>
                            )}
                            <Link
                                to={`/settings?tab=format${selectedTemplate.id ? `&template=${selectedTemplate.id}` : ''}`}
                                className="text-fg underline-offset-4 hover:underline"
                            >
                                {fcrTemplates.length > 1 ? 'Edit' : 'Edit or add templates'}
                            </Link>
                        </div>
                        <button
                            type="button"
                            onClick={processData}
                            disabled={!inputData || isProcessing}
                            className="btn btn-primary btn-lg w-full sm:w-auto"
                        >
                            {isProcessing ? (
                                <>
                                    <Loader className="animate-spin" />
                                    Processing...
                                </>
                            ) : (
                                <>
                                    <Eye />
                                    {inputData ? `Process ${inputData.length} rows` : 'Process data'}
                                </>
                            )}
                        </button>
                    </div>
                </section>

                {/* The picked format differs from the one that made these boxes */}
                {processedData && processedTemplate && (processedTemplate.id || null) !== (selectedTemplate.id || null) && (
                    <div className="note note-warning mb-6" role="status">
                        <Info aria-hidden="true" />
                        <span>
                            These boxes use the “{processedTemplate.name}” format.{' '}
                            {inputData ? (
                                <>Click <strong className="font-medium">Process data</strong> to switch to “{selectedTemplate.name}”. Copy progress is kept.</>
                            ) : (
                                <>To switch to “{selectedTemplate.name}”, upload the file again and process it.</>
                            )}
                        </span>
                    </div>
                )}

                {/* Step 3 — Review & copy */}
                {processedData ? (
                    <section id="step-review" className={`card mb-6 scroll-mt-24 ${CURRENT_CARD}`} aria-labelledby="fcr-step-review">
                        <StepHeader
                            id="fcr-step-review"
                            step="3"
                            state="current"
                            title="Copy & save"
                            description={
                                <>
                                    Click a box or its Copy button to copy the entry to your clipboard.
                                    {processedTemplate && (
                                        <span className="ml-2 inline-flex items-center gap-1 align-middle text-[12px] text-fg-subtle">
                                            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                                            {processedTemplate.name} format
                                        </span>
                                    )}
                                </>
                            }
                            aside={
                                <div className="w-full sm:w-60">
                                    <div className="mb-1.5 flex items-center justify-between text-xs text-fg-muted">
                                        <span>Progress</span>
                                        <span className="tabular font-mono">{copiedCount} / {totalCount}</span>
                                    </div>
                                    <div
                                        className={`progress ${isComplete ? 'progress-success' : ''}`}
                                        role="progressbar"
                                        aria-label="Copy progress"
                                        aria-valuemin={0}
                                        aria-valuemax={totalCount}
                                        aria-valuenow={copiedCount}
                                    >
                                        <span style={{ width: `${progressPercent}%` }} />
                                    </div>
                                </div>
                            }
                        />

                        {saveRow}

                        {/* Search and filter controls */}
                        <div className="flex flex-col gap-3 border-b border-border px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                            <div className="relative w-full lg:max-w-sm">
                                <label htmlFor="fcr-search" className="sr-only">Search by invoice number or description</label>
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
                                <input
                                    id="fcr-search"
                                    ref={searchInputRef}
                                    type="text"
                                    placeholder="Search by invoice number or description..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="input input-with-icon pr-10"
                                />
                                {searchTerm && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchTerm('')}
                                        className="btn btn-ghost btn-icon btn-sm absolute right-1 top-1/2 -translate-y-1/2"
                                        aria-label="Clear search"
                                        title="Clear search"
                                    >
                                        <X />
                                    </button>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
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
                                <div className="segmented" role="group" aria-label="Filter by copy status">
                                    {['all', 'copied', 'not-copied'].map((filter) => (
                                        <button
                                            type="button"
                                            key={filter}
                                            onClick={() => setCurrentFilter(filter)}
                                            aria-pressed={currentFilter === filter}
                                        >
                                            {filter === 'all' ? 'All' : filter === 'copied' ? 'Copied' : 'Not copied'}
                                        </button>
                                    ))}
                                </div>

                                {filteredData.length > 0 && (
                                    <span className="tabular font-mono text-xs text-fg-muted">
                                        Showing {filteredData.length} of {processedData.length} boxes
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* FCR Boxes Grid */}
                        {filteredData.length > 0 ? (
                            <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2 lg:grid-cols-3">
                                {filteredData.map((item) => {
                                    const isCopied = Boolean(copiedBoxes[item.id]);
                                    const isEditing = editingId === item.id;

                                    return (
                                        <article
                                            key={item.id}
                                            {...keyboard.getBoxProps(item)}
                                            className={`card flex flex-col overflow-hidden ${isEditing ? 'ring-2 ring-fg/20' : 'card-hover cursor-pointer'} ${ACTIVE_BOX_CLASSES} ${isCopied && !isEditing ? 'bg-bg-subtle' : ''}`}
                                            onClick={() => {
                                                if (isEditing) return;
                                                keyboard.setActiveId(item.id);
                                                copyToClipboard(item.id, item.formattedText);
                                            }}
                                        >
                                            {/* Header */}
                                            <div className="flex items-center gap-3 border-b border-border px-4 py-3">
                                                <span className="tabular font-mono text-xs text-fg-subtle">
                                                    #{String(item.index).padStart(2, '0')}
                                                </span>
                                                <h3 className="min-w-0 flex-1 truncate text-sm font-medium tracking-[-0.01em]">
                                                    Invoice No. {item.invoiceNo}
                                                </h3>
                                                {item.edited && (
                                                    <span className="badge badge-blue" title="Text changed by hand">
                                                        <Pencil aria-hidden="true" />
                                                        Edited
                                                    </span>
                                                )}
                                                {isCopied && (
                                                    <span className="badge badge-green">
                                                        <Check aria-hidden="true" />
                                                        Copied
                                                    </span>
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
                                                <pre className={`flex-1 whitespace-pre-wrap break-words px-4 py-4 font-mono text-[12.5px] leading-6 ${isCopied ? 'text-fg-muted' : 'text-fg'}`}>
                                                    {item.formattedText}
                                                </pre>
                                            )}

                                            {/* Actions */}
                                            {!isEditing && (
                                            <div className="flex items-center justify-end gap-1.5 border-t border-border px-4 py-2.5">
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        keyboard.setActiveId(item.id);
                                                        setEditingId(item.id);
                                                    }}
                                                    className="btn btn-ghost btn-sm mr-auto"
                                                    aria-label={`Edit the text of invoice ${item.invoiceNo}`}
                                                    title="Edit text (E)"
                                                >
                                                    <Pencil />
                                                    Edit
                                                </button>
                                                {/* Undo button for copied boxes */}
                                                {isCopied && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            undoCopy(item.id);
                                                        }}
                                                        className="btn btn-ghost btn-sm"
                                                        aria-label={`Remove copied status from invoice ${item.invoiceNo}`}
                                                        title="Remove copied status"
                                                    >
                                                        <Undo2 />
                                                        Undo
                                                    </button>
                                                )}
                                                {/* Copy button */}
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        copyToClipboard(item.id, item.formattedText);
                                                    }}
                                                    className="btn btn-secondary btn-sm"
                                                    aria-label={`${isCopied ? 'Copy again' : 'Copy'} invoice ${item.invoiceNo}`}
                                                    title="Copy content"
                                                >
                                                    {isCopied ? <Check className="text-success" /> : <Copy />}
                                                    {isCopied ? 'Copied' : 'Copy'}
                                                </button>
                                            </div>
                                            )}
                                        </article>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center px-5 py-14 text-center">
                                <Search className="mb-3 h-5 w-5 text-fg-subtle" aria-hidden="true" />
                                <p className="text-sm font-medium text-fg">No boxes match</p>
                                <p className="copy mt-1">Try a different search term or filter.</p>
                            </div>
                        )}
                    </section>
                ) : (
                    /* Nothing processed yet */
                    <section id="step-review" className="card mb-6 scroll-mt-24" aria-labelledby="fcr-step-review">
                        <StepHeader
                            id="fcr-step-review"
                            step="3"
                            state="todo"
                            title="Copy & save"
                            description="Your FCR boxes appear here after step 2."
                        />
                        <ul className="grid gap-3 p-5 text-[13px] text-fg-muted md:grid-cols-3">
                            <li className="flex gap-2.5">
                                <Copy className="mt-0.5 h-4 w-4 shrink-0 text-fg-subtle" aria-hidden="true" />
                                <span>Click a box, or press <kbd className="kbd">Enter</kbd>, to copy it. Copied boxes get a green badge.</span>
                            </li>
                            <li className="flex gap-2.5">
                                <Save className="mt-0.5 h-4 w-4 shrink-0 text-fg-subtle" aria-hidden="true" />
                                <span>Name the project and save it to keep your progress on any device.</span>
                            </li>
                            <li className="flex gap-2.5">
                                <Keyboard className="mt-0.5 h-4 w-4 shrink-0 text-fg-subtle" aria-hidden="true" />
                                <span>Press <kbd className="kbd">?</kbd> any time to see the keyboard shortcuts.</span>
                            </li>
                        </ul>
                    </section>
                )}

                {stage > 1 && savedProjects.length > 0 && recentProjects('Other projects', 'Open another saved project. Your current draft stays saved on this device.')}

                {/* Logs section */}
                {logs.length > 0 && (
                    <section className="card overflow-hidden" aria-labelledby="fcr-log-title">
                        <div className="card-header flex items-center justify-between py-3">
                            <div className="flex items-center gap-2">
                                <h2 id="fcr-log-title" className="text-sm font-medium tracking-normal">Processing log</h2>
                                <span className="badge tabular">{logs.length}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setLogs([])}
                                className="btn btn-ghost btn-sm"
                            >
                                Clear log
                            </button>
                        </div>
                        <ol className="max-h-64 overflow-y-auto bg-bg-subtle px-5 py-3 font-mono text-xs leading-6">
                            {logs.map((log, index) => (
                                <li key={index} className="flex items-start gap-3">
                                    <span className="tabular shrink-0 text-fg-subtle">{log.timestamp}</span>
                                    {log.type === 'error' ? (
                                        <AlertCircle className="mt-[5px] h-3.5 w-3.5 shrink-0 text-danger" aria-label="Error" />
                                    ) : log.type === 'success' ? (
                                        <CheckCircle className="mt-[5px] h-3.5 w-3.5 shrink-0 text-success" aria-label="Success" />
                                    ) : (
                                        <Info className="mt-[5px] h-3.5 w-3.5 shrink-0 text-fg-subtle" aria-label="Info" />
                                    )}
                                    <span
                                        className={
                                            log.type === 'error'
                                                ? 'text-danger'
                                                : log.type === 'success'
                                                    ? 'text-success'
                                                    : 'text-fg-muted'
                                        }
                                    >
                                        {log.message}
                                    </span>
                                </li>
                            ))}
                        </ol>
                    </section>
                )}
            </div>
        </div>
    );
};

export default FCRDraftGenerator;
