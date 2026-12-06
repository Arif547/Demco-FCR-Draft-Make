import React, { useState, useEffect, useCallback } from 'react';
import { Box, Plus, Trash2, Check, AlertCircle, ArrowUpRight, RotateCw, Archive, ArchiveRestore, Undo2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { projectsApi } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import InvoiceSearch from '../components/projects/InvoiceSearch';
import TeamActivity from '../components/projects/TeamActivity';

const PageHeader = ({ children, action }) => (
    <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
            <h1 className="heading-lg mb-2">Projects</h1>
            <p className="copy">Manage and track your FCR project progress.</p>
            {children}
        </div>
        {action}
    </div>
);

const ProjectsDashboard = () => {
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [pagination, setPagination] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [archivingIds, setArchivingIds] = useState(() => new Set());
    const [counts, setCounts] = useState(null); // { active, archived }
    const [notice, setNotice] = useState(null); // { text, undo?: () => void, error?: boolean }

    const { user, canCreateProject } = useAuth();

    // Invoice search lives in the URL (?q=) so Back from a project returns to the results
    const [searchParams, setSearchParams] = useSearchParams();
    const searchQuery = searchParams.get('q') || '';
    const searching = searchQuery.trim().length >= 2;
    // Active or Archived projects, also in the URL (?view=archived)
    const archivedView = searchParams.get('view') === 'archived';
    const setView = (archived) => {
        setNotice(null);
        setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            if (archived) next.set('view', 'archived');
            else next.delete('view');
            return next;
        }, { replace: true });
    };
    const setSearchQuery = useCallback((q) => {
        setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            if (q.trim()) next.set('q', q);
            else next.delete('q');
            return next;
        }, { replace: true });
    }, [setSearchParams]);

    useEffect(() => {
        fetchProjects();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- reload when the view changes
    }, [archivedView]);

    const fetchProjects = async (page = 1, { quiet = false } = {}) => {
        try {
            if (!quiet) setLoading(true);
            setError(null);
            const data = await projectsApi.getAll({ page, limit: 20, sort: 'updatedAt', order: 'desc', archived: archivedView });
            setProjects(data.projects || []);
            setPagination(data.pagination || null);
            setCounts(data.counts || null);
        } catch (error) {
            console.error('Error fetching projects:', error);
            setError(error.message);
            setProjects([]);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (projectId, projectName) => {
        if (!confirm(`Are you sure you want to delete "${projectName}"? This cannot be undone.`)) {
            return;
        }

        try {
            setDeletingId(projectId);
            await projectsApi.delete(projectId);
            setProjects(prev => prev.filter(p => p._id !== projectId));
            setCounts((c) => c && { ...c, [archivedView ? 'archived' : 'active']: Math.max(0, c[archivedView ? 'archived' : 'active'] - 1) });
        } catch (error) {
            alert(`Failed to delete: ${error.message}`);
        } finally {
            setDeletingId(null);
        }
    };

    /** Archive (or restore) projects, take them off this list, and offer Undo */
    const setArchived = async (list, archived) => {
        const ids = list.map((p) => p._id);
        setArchivingIds((prev) => new Set([...prev, ...ids]));
        setNotice(null);
        try {
            await projectsApi.archive(ids, archived);
            const moved = new Set(ids);
            setProjects((prev) => prev.filter((p) => !moved.has(p._id)));
            setCounts((c) => c && {
                active: c.active + (archived ? -ids.length : ids.length),
                archived: c.archived + (archived ? ids.length : -ids.length),
            });
            const what = list.length === 1 ? `“${list[0].name || 'Untitled Project'}”` : `${list.length} projects`;
            setNotice({
                text: archived ? `${what} archived. Find ${list.length === 1 ? 'it' : 'them'} under Archived.` : `${what} moved back to active projects.`,
                undo: async () => {
                    setNotice(null);
                    try {
                        await projectsApi.archive(ids, !archived);
                    } catch (err) {
                        setNotice({ text: err.message, error: true });
                    }
                    fetchProjects(pagination?.page || 1, { quiet: true });
                },
            });
        } catch (err) {
            setNotice({ text: `Couldn’t ${archived ? 'archive' : 'restore'}: ${err.message}`, error: true });
        } finally {
            setArchivingIds((prev) => {
                const next = new Set(prev);
                ids.forEach((id) => next.delete(id));
                return next;
            });
        }
    };

    const formatDate = (dateString) => {
        if (!dateString) return 'N/A';
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    if (loading) {
        return (
            <div className="container-page py-10" aria-busy="true">
                <PageHeader />
                <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 6 }, (_, i) => (
                        <div key={i} className="card p-5">
                            <div className="skeleton mb-2 h-5 w-2/3" />
                            <div className="skeleton mb-8 h-3.5 w-16" />
                            <div className="skeleton mb-2 h-1.5 w-full" />
                            <div className="skeleton mb-6 h-3.5 w-24" />
                            <div className="skeleton h-3 w-1/2" />
                        </div>
                    ))}
                </div>
                <span className="sr-only">Loading projects...</span>
            </div>
        );
    }

    if (error) {
        return (
            <div className="container-page py-10">
                <PageHeader />
                <div className="mt-8 max-w-xl space-y-4">
                    <div className="note note-error" role="alert">
                        <AlertCircle />
                        <div>
                            <p className="font-medium">Error loading projects</p>
                            <p className="text-[13px] opacity-90">{error}</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => fetchProjects()}
                        className="btn btn-secondary btn-sm"
                    >
                        <RotateCw />
                        Retry
                    </button>
                </div>
            </div>
        );
    }

    const totalProjects = counts ? (archivedView ? counts.archived : counts.active) : pagination?.total || projects.length;
    // Finished projects on this page that could be archived
    const finished = archivedView ? [] : projects.filter((p) => (p.completionPercentage || 0) >= 100);
    const showViews = archivedView || counts?.archived > 0 || finished.length > 0;

    return (
        <div className="container-page py-10">
            {/* Header */}
            <PageHeader
                action={
                    canCreateProject ? (
                        <Link to="/fcr-draft" className="btn btn-primary">
                            <Plus />
                            New Project
                        </Link>
                    ) : (
                        <div className="flex items-center gap-3">
                            <span className="badge badge-amber">Project limit reached</span>
                            <Link to="/settings?tab=billing" className="btn btn-primary">
                                Upgrade to Pro
                            </Link>
                        </div>
                    )
                }
            >
                <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
                    <div className="flex items-baseline gap-2">
                        <span className="label-mono">{archivedView ? 'Archived' : 'Active projects'}</span>
                        <span className="tabular font-mono text-sm text-fg">{totalProjects}</span>
                    </div>
                    {user?.maxProjects != null && (
                        <div className="flex items-center gap-2">
                            <span className="label-mono">Plan</span>
                            <span className={`badge tabular ${canCreateProject ? '' : 'badge-amber'}`}>
                                {user.planName} · {user.projectCount}/{user.maxProjects} used
                            </span>
                        </div>
                    )}
                </div>
            </PageHeader>

            {(projects.length > 0 || archivedView || counts?.archived > 0) && (
                <div className="mt-8">
                    <InvoiceSearch value={searchQuery} onChange={setSearchQuery} />
                </div>
            )}

            <div className={`mt-8 ${searching ? 'hidden' : ''}`}>
                {!archivedView && <TeamActivity />}

                {showViews && (
                    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                        <div className="segmented" role="group" aria-label="Which projects">
                            <button type="button" onClick={() => setView(false)} aria-pressed={!archivedView}>
                                Active
                                {counts && <span className="tabular ml-1.5 font-mono text-[12px] text-fg-subtle">{counts.active}</span>}
                            </button>
                            <button type="button" onClick={() => setView(true)} aria-pressed={archivedView}>
                                Archived
                                {counts && <span className="tabular ml-1.5 font-mono text-[12px] text-fg-subtle">{counts.archived}</span>}
                            </button>
                        </div>
                        {finished.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setArchived(finished, true)}
                                disabled={finished.some((p) => archivingIds.has(p._id))}
                                className="btn btn-secondary btn-sm"
                                title="Hide fully copied projects from this list. They stay searchable."
                            >
                                <Archive />
                                Archive {finished.length} finished {finished.length === 1 ? 'project' : 'projects'}
                            </button>
                        )}
                    </div>
                )}

                {archivedView && (
                    <p className="mb-5 text-[13px] text-fg-muted">
                        Archived projects stay searchable and open as usual. Restore one to put it back in the main list.
                    </p>
                )}

                {notice && (
                    <div className={`note mb-5 ${notice.error ? 'note-error' : 'note-success'}`} role={notice.error ? 'alert' : 'status'}>
                        {notice.error ? <AlertCircle aria-hidden="true" /> : <Check aria-hidden="true" />}
                        <span className="flex-1">{notice.text}</span>
                        {notice.undo && (
                            <button type="button" onClick={notice.undo} className="btn btn-ghost btn-sm -my-1">
                                <Undo2 /> Undo
                            </button>
                        )}
                    </div>
                )}

                {/* Projects Grid */}
                {projects.length === 0 && archivedView ? (
                    <div className="flex flex-col items-center rounded-xl border border-dashed border-border-strong px-6 py-16 text-center">
                        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface shadow-sm">
                            <Archive className="h-5 w-5 text-fg-muted" />
                        </div>
                        <h3 className="heading-sm mb-1.5">No archived projects</h3>
                        <p className="copy mb-6 max-w-sm">Archive finished projects to keep your main list short.</p>
                        <button type="button" onClick={() => setView(false)} className="btn btn-secondary btn-sm">
                            Back to active projects
                        </button>
                    </div>
                ) : projects.length === 0 ? (
                    <div className="flex flex-col items-center rounded-xl border border-dashed border-border-strong px-6 py-20 text-center">
                        <div className="mb-5 flex h-11 w-11 items-center justify-center rounded-lg border border-border bg-surface shadow-sm">
                            <Box className="h-5 w-5 text-fg-muted" />
                        </div>
                        <h3 className="heading-sm mb-1.5">{counts?.archived > 0 ? 'No active projects' : 'No projects found'}</h3>
                        <p className="copy mb-6 max-w-sm">
                            {counts?.archived > 0
                                ? `All your projects are archived (${counts.archived}). Start a new one, or open Archived to see them.`
                                : 'Create your first FCR project to get started.'}
                        </p>
                        <Link to="/fcr-draft" className="btn btn-primary btn-sm">
                            <Plus />
                            Create Project
                        </Link>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                        {projects.map((project) => {
                            const percentage = project.completionPercentage || 0;
                            const isComplete = percentage >= 100;
                            const isDeleting = deletingId === project._id;
                            const isArchiving = archivingIds.has(project._id);

                            return (
                                <div
                                    key={project._id}
                                    className={`card card-hover group relative flex flex-col ${isDeleting || isArchiving ? 'opacity-60' : ''}`}
                                >
                                    <div className="flex-1 p-5">
                                        {/* Project Header */}
                                        <div className="mb-6 flex items-start justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                                <h3 className="truncate text-[15px] font-medium tracking-[-0.01em] text-fg">
                                                    {/* Stretched link: the whole card opens the project */}
                                                    <Link
                                                        to={`/project/${project._id}`}
                                                        className="after:absolute after:inset-0 after:rounded-xl"
                                                    >
                                                        {project.name || 'Untitled Project'}
                                                    </Link>
                                                </h3>
                                                <p className="mt-0.5 font-mono text-xs text-fg-subtle">
                                                    {project.year || 'No year'}
                                                </p>
                                            </div>
                                            {/* Archive / restore, then delete */}
                                            <div className="relative z-10 -mr-1.5 -mt-1 flex items-center">
                                                <button
                                                    type="button"
                                                    onClick={() => setArchived([project], !archivedView)}
                                                    disabled={isArchiving || isDeleting}
                                                    className="btn btn-ghost btn-icon btn-sm"
                                                    aria-label={`${archivedView ? 'Restore' : 'Archive'} project ${project.name || 'Untitled Project'}`}
                                                    title={archivedView ? 'Restore to active projects' : 'Archive project'}
                                                >
                                                    {isArchiving ? <span className="spinner" /> : archivedView ? <ArchiveRestore /> : <Archive />}
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(project._id, project.name)}
                                                    disabled={isDeleting}
                                                    className="btn btn-ghost btn-icon btn-sm hover:text-danger"
                                                    aria-label={`Delete project ${project.name || 'Untitled Project'}`}
                                                    title="Delete project"
                                                >
                                                    {isDeleting ? <span className="spinner" /> : <Trash2 />}
                                                </button>
                                            </div>
                                        </div>

                                        {/* Progress */}
                                        <div className={`progress ${isComplete ? 'progress-success' : ''}`}>
                                            <span style={{ width: `${percentage}%` }} />
                                        </div>
                                        <div className="mt-2.5 flex items-center justify-between gap-2">
                                            <span className="tabular font-mono text-xs text-fg-muted">
                                                {project.copiedCount || 0} / {project.totalBoxes || 0} copied
                                            </span>
                                            {isComplete ? (
                                                <span className="badge badge-green">
                                                    <Check /> Completed
                                                </span>
                                            ) : (
                                                <span className="tabular font-mono text-xs text-fg-subtle">
                                                    {percentage}%
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    {/* Dates */}
                                    <div className="card-footer flex items-center justify-between gap-3 text-xs text-fg-subtle">
                                        <div className="min-w-0 space-y-0.5">
                                            <p className="truncate">Updated {formatDate(project.updatedAt)}</p>
                                            <p className="truncate">Created {formatDate(project.createdAt)}</p>
                                        </div>
                                        <ArrowUpRight
                                            className="h-4 w-4 shrink-0 text-fg-subtle transition-colors group-hover:text-fg"
                                            aria-hidden="true"
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Pagination */}
                {pagination && pagination.totalPages > 1 && (
                    <nav className="mt-10 flex justify-center" aria-label="Pagination">
                        <div className="segmented">
                            {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map((page) => (
                                <button
                                    key={page}
                                    type="button"
                                    onClick={() => fetchProjects(page)}
                                    aria-pressed={page === pagination.page}
                                    aria-label={`Page ${page}`}
                                    className="tabular font-mono"
                                >
                                    {page}
                                </button>
                            ))}
                        </div>
                    </nav>
                )}
            </div>
        </div>
    );
};

export default ProjectsDashboard;
