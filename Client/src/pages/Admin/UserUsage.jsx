// src/pages/Admin/UserUsage.jsx - how one person uses the app: team, projects, boxes copied, days active
import React, { useEffect, useState } from 'react';
import { AlertCircle, Eye, Loader } from 'lucide-react';
import { adminApi } from '../../utils/api';
import { fmtDate, timeAgo } from './adminFormat';
import ProjectViewer from './ProjectViewer';

const Stat = ({ label, value, hint }) => (
    <div className="rounded-lg border border-border bg-surface px-3 py-2.5">
        <p className="text-[12px] text-fg-subtle">{label}</p>
        <p className="tabular mt-0.5 text-lg font-semibold text-fg">{value}</p>
        {hint && <p className="text-[11px] text-fg-subtle">{hint}</p>}
    </div>
);

/** The last 14 days: bar = boxes copied, dot = signed in and used the app */
const DaysChart = ({ series }) => {
    const max = Math.max(1, ...series.map((d) => d.copied));
    return (
        <div>
            <div className="flex h-16 items-end gap-1" role="img" aria-label="Boxes copied per day, last 14 days">
                {series.map((d) => (
                    <div key={d.date} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${fmtDate(d.date)}: ${d.copied} copied${d.active ? ', active' : ''}`}>
                        <div
                            className={`w-full rounded-sm ${d.copied ? 'bg-fg' : 'bg-border'}`}
                            style={{ height: `${d.copied ? Math.max(8, (d.copied / max) * 100) : 4}%` }}
                        />
                    </div>
                ))}
            </div>
            <div className="mt-1 flex gap-1" aria-hidden="true">
                {series.map((d) => (
                    <span key={d.date} className="flex flex-1 justify-center">
                        <span className={`h-1.5 w-1.5 rounded-full ${d.active ? 'bg-success' : 'bg-transparent'}`} />
                    </span>
                ))}
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-fg-subtle">
                <span>{fmtDate(series[0].date)}</span>
                <span>Today</span>
            </div>
        </div>
    );
};

const UserUsage = ({ userId }) => {
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [projects, setProjects] = useState(null);
    const [viewing, setViewing] = useState(null);

    useEffect(() => {
        let active = true;
        adminApi.getUserUsage(userId)
            .then((d) => active && setData(d))
            .catch((err) => active && setError(err.message));
        adminApi.getUserProjects(userId)
            .then((d) => active && setProjects(d.projects))
            .catch(() => active && setProjects([]));
        return () => { active = false; };
    }, [userId]);

    if (error) return <p className="flex items-center gap-2 text-[13px] text-danger" role="alert"><AlertCircle className="h-4 w-4" /> {error}</p>;
    if (!data) return <p className="flex items-center gap-2 text-[13px] text-fg-muted"><Loader className="h-4 w-4 animate-spin" /> Loading usage…</p>;

    const { team, projects: own, copies, activity } = data;
    return (
        <div className="space-y-4">
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Days active (30 d)" value={activity.activeDays30} hint={`${activity.activeDays7} in the last 7 days`} />
                <Stat label="Boxes copied (30 d)" value={copies.last30} hint={`${copies.last7} in the last 7 days · ${copies.total} ever`} />
                <Stat label="Own projects" value={own.count} hint={`${own.copied} of ${own.boxes} boxes copied`} />
                <Stat label="Last copy" value={copies.lastAt ? timeAgo(copies.lastAt) : '—'} hint={activity.lastActiveAt ? `Last active ${timeAgo(activity.lastActiveAt)}` : 'Not tracked yet'} />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
                <div>
                    <p className="field-label">Last 14 days</p>
                    <DaysChart series={activity.series} />
                    <p className="mt-2 text-[11px] text-fg-subtle">
                        Bars are boxes copied, green dots are days in the app.
                        {activity.trackedSince ? ` Days active are counted since ${fmtDate(activity.trackedSince)}.` : ' Days active are counted from when this person next uses the app.'}
                        {' '}PO Processor and Data Formatter run in the browser, so their use isn’t counted.
                    </p>
                </div>

                <div className="space-y-3">
                    <div>
                        <p className="field-label">Team</p>
                        <p className="text-[13px] text-fg">
                            {team ? <>{team.name} <span className="text-fg-subtle">· {team.role} · {team.members} {team.members === 1 ? 'member' : 'members'}</span></> : <span className="text-fg-subtle">No team</span>}
                        </p>
                    </div>
                    <div>
                        <p className="field-label">Projects they can open{projects ? ` (${projects.length})` : ''}</p>
                        {!projects ? (
                            <p className="text-[13px] text-fg-muted"><Loader className="mr-1 inline h-3.5 w-3.5 animate-spin" /> Loading…</p>
                        ) : projects.length === 0 ? (
                            <p className="text-[13px] text-fg-subtle">None yet.</p>
                        ) : (
                            <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-surface text-[13px]">
                                {projects.map((p) => (
                                    <li key={p.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
                                        <span className="min-w-0 truncate font-medium text-fg">
                                            {p.name} <span className="font-normal text-fg-subtle">{p.year}{p.own ? '' : ` · ${p.owner}’s`}{p.archived ? ' · archived' : ''}</span>
                                        </span>
                                        <span className="flex shrink-0 items-center gap-2">
                                            <span className="tabular text-fg-muted">{p.copied}/{p.boxes} · {timeAgo(p.updatedAt)}</span>
                                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setViewing(p.id)} aria-label={`View ${p.name}, read-only`}>
                                                <Eye /> View
                                            </button>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                    {copies.topProjects.length > 0 && (
                        <div>
                            <p className="field-label">Copied most in</p>
                            <p className="text-[13px] text-fg-muted">{copies.topProjects.map((p) => `${p.name} (${p.copied})`).join(' · ')}</p>
                        </div>
                    )}
                </div>
            </div>
            {viewing && <ProjectViewer projectId={viewing} onClose={() => setViewing(null)} />}
        </div>
    );
};

export default UserUsage;
