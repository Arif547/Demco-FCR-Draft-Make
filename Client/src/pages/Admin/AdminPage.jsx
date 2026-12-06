// src/pages/Admin/AdminPage.jsx - site admin dashboard (/admin). The server checks admin access too.
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { AlertCircle, FolderInput, History, MessageSquare, LayoutDashboard, Layers, Receipt, RefreshCw, ShieldAlert, SlidersHorizontal, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { adminApi } from '../../utils/api';
import AdminOverview from './AdminOverview';
import AdminPayments from './AdminPayments';
import AdminUsers from './AdminUsers';
import AdminPlans from './AdminPlans';
import AdminSite from './AdminSite';
import AdminActivity from './AdminActivity';
import AdminOldProjects from './AdminOldProjects';
import AdminFeedback from './AdminFeedback';

const TABS = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'plans', label: 'Plans', icon: Layers },
    { id: 'payments', label: 'Payments', icon: Receipt },
    { id: 'users', label: 'Users', icon: Users },
    { id: 'projects', label: 'Old projects', icon: FolderInput },
    { id: 'feedback', label: 'Feedback', icon: MessageSquare },
    { id: 'site', label: 'Site controls', icon: SlidersHorizontal },
    { id: 'activity', label: 'Activity', icon: History },
];

const AdminPage = () => {
    const { user, signOut } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();
    const [stats, setStats] = useState(null);
    const [error, setError] = useState(null);
    const [errorCode, setErrorCode] = useState(null); // ReauthRequired, EmailNotVerified, MfaRequired…

    const tab = TABS.some((t) => t.id === searchParams.get('tab')) ? searchParams.get('tab') : 'overview';
    const planFilter = searchParams.get('plan') || 'all';

    const goTo = (id, extra = {}) => setSearchParams({ tab: id, ...extra }, { replace: true });

    const loadStats = useCallback(async () => {
        setError(null);
        setErrorCode(null);
        try {
            setStats(await adminApi.getStats());
        } catch (err) {
            setError(err.message);
            setErrorCode(err.data?.error || null);
        }
    }, []);

    useEffect(() => {
        if (user?.isAdmin) loadStats();
    }, [user?.isAdmin, loadStats]);

    if (!user?.isAdmin) {
        return (
            <div className="container-page flex flex-col items-center py-24 text-center">
                <ShieldAlert className="mb-4 h-8 w-8 text-fg-subtle" aria-hidden="true" />
                <h1 className="heading-md">Admins only</h1>
                <p className="copy mt-2 max-w-sm">Your account can’t open the admin dashboard.</p>
                <Link to="/" className="btn btn-secondary mt-6">Back to home</Link>
            </div>
        );
    }

    return (
        <div>
            <div className="border-b border-border">
                <div className="container-page flex flex-wrap items-end justify-between gap-4 pb-0 pt-10">
                    <div>
                        <p className="label-mono mb-2">Admin</p>
                        <h1 className="heading-lg">Dashboard</h1>
                        <p className="copy mt-2">Check payments, manage plans and see how FCRDEMCO is used.</p>
                    </div>
                    <button type="button" onClick={loadStats} className="btn btn-secondary btn-sm mb-1">
                        <RefreshCw /> Refresh
                    </button>
                    <nav aria-label="Admin sections" className="-mb-px flex w-full gap-1 overflow-x-auto">
                        {TABS.map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => goTo(t.id)}
                                aria-current={tab === t.id ? 'page' : undefined}
                                className={`flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm transition-colors ${
                                    tab === t.id ? 'border-fg font-medium text-fg' : 'border-transparent text-fg-muted hover:text-fg'
                                }`}
                            >
                                <t.icon className="h-4 w-4" aria-hidden="true" />
                                {t.label}
                                {t.id === 'payments' && stats?.pendingPayments > 0 && (
                                    <span className="badge badge-amber tabular px-1.5 text-[11px]">{stats.pendingPayments}</span>
                                )}
                                {t.id === 'activity' && stats?.errors24h > 0 && (
                                    <span className="badge badge-red tabular px-1.5 text-[11px]" title="Errors in the last 24 hours">{stats.errors24h}</span>
                                )}
                                {t.id === 'feedback' && stats?.feedbackNew > 0 && (
                                    <span className="badge badge-amber tabular px-1.5 text-[11px]">{stats.feedbackNew}</span>
                                )}
                                {t.id === 'projects' && stats?.unownedProjects > 0 && (
                                    <span className="badge badge-outline tabular px-1.5 text-[11px]">{stats.unownedProjects}</span>
                                )}
                            </button>
                        ))}
                    </nav>
                </div>
            </div>

            <div className="container-page py-8">
                {error && (
                    <div className="note note-error mb-6" role="alert">
                        <AlertCircle aria-hidden="true" />
                        <span>{error}</span>
                        {errorCode === 'ReauthRequired' && (
                            <button type="button" className="btn btn-secondary btn-sm ml-auto shrink-0" onClick={() => signOut()}>Sign in again</button>
                        )}
                        {errorCode === 'EmailNotVerified' && (
                            <Link to="/settings?tab=security" className="btn btn-secondary btn-sm ml-auto shrink-0">Open Security</Link>
                        )}
                    </div>
                )}
                {tab === 'overview' && (
                    <AdminOverview
                        stats={stats}
                        goTo={goTo}
                        onBillingChange={(billing) => setStats((s) => ({ ...s, billing }))}
                    />
                )}
                {tab === 'plans' && <AdminPlans onChanged={loadStats} />}
                {tab === 'payments' && <AdminPayments onChanged={loadStats} />}
                {tab === 'users' && <AdminUsers initialPlan={planFilter} onChanged={loadStats} />}
                {tab === 'projects' && <AdminOldProjects onChanged={loadStats} />}
                {tab === 'feedback' && <AdminFeedback onChanged={loadStats} />}
                {tab === 'site' && <AdminSite onChanged={loadStats} />}
                {tab === 'activity' && <AdminActivity errorCount={stats?.errors24h || 0} onChanged={loadStats} />}
            </div>
        </div>
    );
};

export default AdminPage;
