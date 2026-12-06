// src/components/projects/TeamActivity.jsx - boxes copied today and this week, per person, and the latest copies
import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { Activity, ChevronDown, ChevronUp } from 'lucide-react';
import { projectsApi } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

const ago = (at) => {
    const mins = Math.round((Date.now() - new Date(at)) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours} h ago`;
    return new Date(at).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
};

const initials = (name) =>
    String(name || '?')
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join('');

const SHOW_RECENT = 5;

const TeamActivity = () => {
    const { user } = useAuth();
    const myId = user?.id ? String(user.id) : null;
    const [data, setData] = useState(null);
    const [showAll, setShowAll] = useState(false);

    const load = useCallback(async () => {
        try {
            const todayStart = new Date();
            todayStart.setHours(0, 0, 0, 0);
            setData(await projectsApi.activity(todayStart.toISOString()));
        } catch {
            /* not important enough to show an error: the panel just stays hidden */
        }
    }, []);

    useEffect(() => {
        load();
        window.addEventListener('focus', load);
        return () => window.removeEventListener('focus', load);
    }, [load]);

    if (!data || data.totals.week === 0) return null;

    const nameOf = (p) => (p.byId && p.byId === myId ? 'You' : p.by || 'A teammate');
    const solo = data.people.length === 1 && data.people[0].byId === myId;
    const maxWeek = Math.max(...data.people.map((p) => p.week), 1);
    const recent = showAll ? data.recent : data.recent.slice(0, SHOW_RECENT);

    return (
        <section className="card mb-8" aria-labelledby="activity-title">
            <div className="card-header flex flex-wrap items-center justify-between gap-3">
                <h2 id="activity-title" className="flex items-center gap-2 text-sm font-medium">
                    <Activity className="h-4 w-4 text-fg-subtle" aria-hidden="true" />
                    {solo ? 'Your activity' : 'Team activity'}{' '}
                    <span className="font-normal text-fg-subtle">· last 7 days</span>
                </h2>
                <div className="flex items-baseline gap-5 text-[13px]">
                    <span>
                        <span className="tabular font-mono text-fg">{data.totals.today}</span>
                        <span className="text-fg-subtle"> copied today</span>
                    </span>
                    <span>
                        <span className="tabular font-mono text-fg">{data.totals.week}</span>
                        <span className="text-fg-subtle"> this week</span>
                    </span>
                </div>
            </div>

            <div className="grid gap-6 p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                {/* Per person */}
                <ul className="space-y-3" aria-label="Boxes copied per person">
                    {data.people.map((p) => (
                        <li key={p.byId || p.by} className="flex items-center gap-3">
                            <span
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-[11px] font-medium text-fg-muted"
                                aria-hidden="true"
                            >
                                {initials(p.by)}
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-baseline justify-between gap-2">
                                    <p className="truncate text-[13px] font-medium text-fg">{nameOf(p)}</p>
                                    <p className="tabular shrink-0 font-mono text-[12px] text-fg-muted">
                                        {p.today} today · {p.week} this week
                                    </p>
                                </div>
                                <div className="progress mt-1.5" aria-hidden="true">
                                    <span style={{ width: `${Math.round((p.week / maxWeek) * 100)}%` }} />
                                </div>
                                <p className="mt-1 text-[11px] text-fg-subtle">Last copy {ago(p.lastAt)}</p>
                            </div>
                        </li>
                    ))}
                </ul>

                {/* Latest copies */}
                <div className="min-w-0">
                    <p className="label-mono mb-2">Latest copies</p>
                    <ol className="divide-y divide-border rounded-lg border border-border">
                        {recent.map((r) => (
                            <li key={`${r.projectId}-${r.boxId}`}>
                                <Link
                                    to={`/project/${r.projectId}?box=${encodeURIComponent(r.boxId)}`}
                                    className="flex items-center gap-3 px-3 py-2 text-[13px] transition-colors hover:bg-bg-subtle"
                                >
                                    <span className="min-w-0 flex-1 truncate">
                                        <span className="font-medium text-fg">{nameOf(r)}</span>
                                        <span className="text-fg-muted"> copied invoice </span>
                                        <span className="font-mono text-fg">{r.invoiceNo || r.boxId}</span>
                                        <span className="text-fg-muted"> in {r.projectName}</span>
                                    </span>
                                    <time dateTime={r.at} className="tabular shrink-0 text-[12px] text-fg-subtle">{ago(r.at)}</time>
                                </Link>
                            </li>
                        ))}
                    </ol>
                    {data.recent.length > SHOW_RECENT && (
                        <button type="button" onClick={() => setShowAll((v) => !v)} className="btn btn-ghost btn-sm mt-2">
                            {showAll ? <ChevronUp /> : <ChevronDown />}
                            {showAll ? 'Show fewer' : `Show ${data.recent.length - SHOW_RECENT} more`}
                        </button>
                    )}
                </div>
            </div>
        </section>
    );
};

export default TeamActivity;
