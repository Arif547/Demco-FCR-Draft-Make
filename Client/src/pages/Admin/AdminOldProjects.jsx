// src/pages/Admin/AdminOldProjects.jsx - projects saved before accounts existed have no owner, so nobody
// can open them. An admin picks some and gives them to a user (and that user's team).
import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Check, FolderCheck, FolderInput, Loader, Search } from 'lucide-react';
import { adminApi } from '../../utils/api';
import { DAY_MS, fmtDate, timeAgo } from './adminFormat';

const RECENT_DAYS = 14;

const AdminOldProjects = ({ onChanged }) => {
    const [projects, setProjects] = useState(null);
    const [error, setError] = useState(null);
    const [selected, setSelected] = useState(() => new Set());
    const [search, setSearch] = useState('');
    const [users, setUsers] = useState(null);
    const [userId, setUserId] = useState('');
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(null);

    const load = useCallback(async () => {
        setError(null);
        try {
            const data = await adminApi.getUnownedProjects();
            setProjects(data.projects);
            // Keep only selections that are still in the list
            setSelected((prev) => new Set(data.projects.filter((p) => prev.has(p.id)).map((p) => p.id)));
        } catch (err) {
            setError(err.message);
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    // Users to give the projects to; searched by name or email
    useEffect(() => {
        let active = true;
        const t = setTimeout(async () => {
            try {
                const data = await adminApi.getUsers({ search: search.trim(), limit: 50 });
                if (!active) return;
                setUsers(data.users);
                setUserId((current) => (data.users.some((u) => u.id === current) ? current : data.users[0]?.id || ''));
            } catch (err) {
                if (active) setError(err.message);
            }
        }, 250);
        return () => {
            active = false;
            clearTimeout(t);
        };
    }, [search]);

    const user = users?.find((u) => u.id === userId);
    const allSelected = projects?.length > 0 && selected.size === projects.length;
    const newest = projects?.[0];
    const recentlySaved = newest && Date.now() - new Date(newest.updatedAt) < RECENT_DAYS * DAY_MS;

    const toggle = (id) =>
        setSelected((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });

    const toggleAll = () => setSelected(allSelected ? new Set() : new Set(projects.map((p) => p.id)));

    const assign = async () => {
        if (!user || selected.size === 0) return;
        const n = selected.size;
        if (!window.confirm(
            `Give ${n} ${n === 1 ? 'project' : 'projects'} to ${user.name} (${user.email})?\n\n` +
            'They (and their team) will see them in Projects. This can’t be undone from here.'
        )) return;
        setBusy(true);
        setMessage(null);
        try {
            const res = await adminApi.assignUnownedProjects([...selected], user.id);
            const renamed = res.assigned.filter((p) => p.renamedFrom);
            const parts = [`Gave ${res.assigned.length} ${res.assigned.length === 1 ? 'project' : 'projects'} to ${res.user.name}.`];
            if (renamed.length) {
                parts.push(`Renamed because they already had one with that name: ${renamed.map((p) => `“${p.renamedFrom}” → “${p.name}”`).join(', ')}.`);
            }
            if (res.skipped) parts.push(`${res.skipped} were already taken or deleted.`);
            setMessage({ type: 'success', text: parts.join(' ') });
            setSelected(new Set());
            await load();
            onChanged?.();
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="animate-in space-y-4">
            <p className="max-w-3xl text-[13px] text-fg-muted">
                These projects were saved before accounts existed, so they have no owner and nobody can open them.
                Choose the ones that belong to someone and give them to that user. Their team will see them too.
            </p>

            {recentlySaved && (
                <div className="note note-warning" role="status">
                    <AlertCircle aria-hidden="true" />
                    <span>
                        The newest one was saved {timeAgo(newest.updatedAt)} ({fmtDate(newest.updatedAt)}). The old site
                        (fcr-draft.netlify.app) may still be saving projects here without an owner, so more can appear.
                    </span>
                </div>
            )}

            {message && (
                <div className={`note ${message.type === 'success' ? 'note-success' : 'note-error'}`} role={message.type === 'success' ? 'status' : 'alert'}>
                    {message.type === 'success' ? <Check aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}
                    <span>{message.text}</span>
                </div>
            )}
            {error && <div className="note note-error" role="alert"><AlertCircle aria-hidden="true" /><span>{error}</span></div>}

            {!projects ? (
                <div className="card flex items-center justify-center gap-2 p-10 text-sm text-fg-muted">
                    <Loader className="h-4 w-4 animate-spin" /> Loading…
                </div>
            ) : projects.length === 0 ? (
                <div className="card flex flex-col items-center gap-2 p-10 text-center text-sm text-fg-muted">
                    <FolderCheck className="h-5 w-5" aria-hidden="true" />
                    Every project has an owner.
                </div>
            ) : (
                <>
                    {/* Who gets them */}
                    <div className="card flex flex-wrap items-end gap-3 p-4">
                        <div className="min-w-[12rem] flex-1">
                            <label htmlFor="old-user-search" className="field-label">Find user</label>
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" aria-hidden="true" />
                                <input
                                    id="old-user-search"
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Name or email"
                                    className="input input-with-icon"
                                />
                            </div>
                        </div>
                        <div className="min-w-[14rem] flex-[2]">
                            <label htmlFor="old-user" className="field-label">Give to</label>
                            <select
                                id="old-user"
                                value={userId}
                                onChange={(e) => setUserId(e.target.value)}
                                disabled={!users?.length}
                                className="input"
                            >
                                {!users && <option value="">Loading users…</option>}
                                {users?.length === 0 && <option value="">No user matches</option>}
                                {users?.map((u) => (
                                    <option key={u.id} value={u.id}>
                                        {u.name} ({u.email}) · {u.plan === 'yearly' ? 'Pro' : 'Free'}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <button
                            type="button"
                            onClick={assign}
                            disabled={busy || !user || selected.size === 0}
                            className="btn btn-primary"
                        >
                            {busy ? <Loader className="animate-spin" /> : <FolderInput />}
                            {selected.size === 0
                                ? 'Choose projects below'
                                : `Give ${selected.size} ${selected.size === 1 ? 'project' : 'projects'}${user ? ` to ${user.name}` : ''}`}
                        </button>
                        {user && user.plan !== 'yearly' && selected.size > 0 && (
                            <p className="basis-full text-[12px] text-fg-subtle">
                                {user.name} is on the free plan ({user.projectCount}/{user.maxProjects} projects). They’ll see these,
                                but can’t create new projects until they upgrade.
                            </p>
                        )}
                    </div>

                    {/* Which projects */}
                    <div className="card overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-[13px]">
                                <thead>
                                    <tr className="border-b border-border bg-bg-subtle text-left text-[12px] text-fg-subtle">
                                        <th className="w-10 px-4 py-2">
                                            <input
                                                type="checkbox"
                                                checked={allSelected}
                                                ref={(el) => {
                                                    if (el) el.indeterminate = selected.size > 0 && !allSelected;
                                                }}
                                                onChange={toggleAll}
                                                aria-label="Select all projects"
                                                className="h-4 w-4 accent-[var(--fg)]"
                                            />
                                        </th>
                                        <th className="px-4 py-2 font-medium">Project</th>
                                        <th className="px-4 py-2 font-medium">Year</th>
                                        <th className="px-4 py-2 text-right font-medium">Boxes</th>
                                        <th className="px-4 py-2 text-right font-medium">Copied</th>
                                        <th className="px-4 py-2 font-medium">Last changed</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                    {projects.map((p) => {
                                        const checked = selected.has(p.id);
                                        return (
                                            <tr
                                                key={p.id}
                                                onClick={() => toggle(p.id)}
                                                className={`cursor-pointer transition-colors ${checked ? 'bg-bg-subtle' : 'hover:bg-bg-subtle'}`}
                                            >
                                                <td className="px-4 py-2.5">
                                                    <input
                                                        type="checkbox"
                                                        checked={checked}
                                                        onChange={() => toggle(p.id)}
                                                        onClick={(e) => e.stopPropagation()}
                                                        aria-label={`Select ${p.name}`}
                                                        className="h-4 w-4 accent-[var(--fg)]"
                                                    />
                                                </td>
                                                <td className="px-4 py-2.5 font-medium text-fg">{p.name}</td>
                                                <td className="tabular px-4 py-2.5 text-fg-muted">{p.year}</td>
                                                <td className="tabular px-4 py-2.5 text-right">{p.boxes}</td>
                                                <td className="tabular px-4 py-2.5 text-right text-fg-muted">{p.copied}</td>
                                                <td className="tabular whitespace-nowrap px-4 py-2.5 text-fg-muted">{fmtDate(p.updatedAt)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        <div className="card-footer tabular text-[12px] text-fg-subtle">
                            {projects.length} {projects.length === 1 ? 'project' : 'projects'} with no owner · {selected.size} selected
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default AdminOldProjects;
