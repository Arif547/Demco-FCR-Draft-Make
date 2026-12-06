// src/pages/Settings/SettingsPage.jsx - User Settings & Team Management
import React, { useState, useEffect } from 'react';
import {
    User, Mail, Building2, Users, Crown, CreditCard,
    Plus, Trash2, Loader, Check, AlertCircle, X, Edit2, Save, FileText, ShieldCheck
} from 'lucide-react';
import { useSearchParams } from 'react-router';
import FcrFormatSection from './FcrFormatSection';
import BillingSection from './BillingSection';
import SecuritySection from './SecuritySection';
import CompanySection from './CompanySection';
import PlanLocked from './PlanLocked';
import { useAuth } from '../../context/AuthContext';
import { authApi, organizationsApi } from '../../utils/api';

// Shared presentational helpers
const CardHeader = ({ title, description, action }) => (
    <div className="card-header flex items-start justify-between gap-4">
        <div>
            <h2 className="heading-sm">{title}</h2>
            {description && <p className="copy mt-1">{description}</p>}
        </div>
        {action}
    </div>
);

const Message = ({ message }) =>
    message ? (
        <div
            className={`note ${message.type === 'success' ? 'note-success' : 'note-error'}`}
            role={message.type === 'success' ? 'status' : 'alert'}
        >
            {message.type === 'success' ? <Check /> : <AlertCircle />}
            <span>{message.text}</span>
        </div>
    ) : null;

const SettingsPage = () => {
    const { user, organization, refreshProfile } = useAuth();
    const [searchParams, setSearchParams] = useSearchParams();

    const tabs = [
        { id: 'profile', label: 'Profile', icon: User },
        { id: 'security', label: 'Security', icon: ShieldCheck },
        { id: 'company', label: 'Company', icon: Building2 },
        { id: 'format', label: 'FCR format', icon: FileText },
        { id: 'team', label: 'Team', icon: Users },
        { id: 'billing', label: 'Billing', icon: CreditCard },
    ];

    // The active tab lives in the URL (?tab=format) so other pages can link straight to it
    const requestedTab = searchParams.get('tab');
    const activeTab = tabs.some((t) => t.id === requestedTab) ? requestedTab : 'profile';
    const setActiveTab = (id) => setSearchParams(id === 'profile' ? {} : { tab: id }, { replace: true });

    return (
        <div>
            {/* Page Header */}
            <div className="border-b border-border">
                <div className="container-page py-10">
                    <h1 className="heading-lg">Settings</h1>
                    <p className="copy mt-2">Manage your account, security, company, FCR format, team and billing</p>
                </div>
            </div>

            <div className="container-page grid gap-8 py-10 md:grid-cols-[200px_minmax(0,1fr)]">
                {/* Sub-navigation */}
                <nav aria-label="Settings sections">
                    <ul className="-mx-1 flex gap-1 overflow-x-auto px-1 md:mx-0 md:flex-col md:overflow-visible md:px-0">
                        {tabs.map(tab => (
                            <li key={tab.id}>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab(tab.id)}
                                    aria-current={activeTab === tab.id ? 'page' : undefined}
                                    className={`flex w-full items-center gap-2 whitespace-nowrap rounded-md px-3 py-2 text-sm transition-colors ${
                                        activeTab === tab.id
                                            ? 'bg-muted font-medium text-fg'
                                            : 'text-fg-muted hover:bg-muted hover:text-fg'
                                    }`}
                                >
                                    <tab.icon className="h-4 w-4" />
                                    {tab.label}
                                </button>
                            </li>
                        ))}
                    </ul>
                </nav>

                {/* Tab Content */}
                <div className="min-w-0">
                    {activeTab === 'profile' && <ProfileSection user={user} refreshProfile={refreshProfile} />}
                    {activeTab === 'security' && <SecuritySection />}
                    {activeTab === 'company' && (organization?.features?.companyDetails === false ? (
                        <PlanLocked title="Company details" what="Company details" planName={user?.planName} onUpgrade={() => setActiveTab('billing')} />
                    ) : (
                        <CompanySection key={organization?.id} organization={organization} refreshProfile={refreshProfile} />
                    ))}
                    {activeTab === 'format' && (organization?.features?.customFormats === false ? (
                        <PlanLocked title="FCR format" what="Custom FCR formats" planName={user?.planName} onUpgrade={() => setActiveTab('billing')} />
                    ) : (
                        <FcrFormatSection organization={organization} refreshProfile={refreshProfile} />
                    ))}
                    {activeTab === 'team' && <TeamSection />}
                    {activeTab === 'billing' && (
                        <BillingSection user={user} refreshProfile={refreshProfile} />
                    )}
                </div>
            </div>
        </div>
    );
};

// ===========================================
// PROFILE SECTION
// ===========================================
const ProfileSection = ({ user, refreshProfile }) => {
    const [name, setName] = useState(user?.name || '');
    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState(null);

    const handleSave = async () => {
        if (!name.trim()) return;
        try {
            setIsSaving(true);
            await authApi.updateProfile({ name: name.trim() });
            await refreshProfile();
            setMessage({ type: 'success', text: 'Profile updated successfully!' });
            setTimeout(() => setMessage(null), 3000);
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <section className="card animate-in">
            <CardHeader
                title="Profile Information"
                description="Your personal details and current plan."
            />

            <div className="space-y-6 p-5">
                <Message message={message} />

                {/* Avatar */}
                <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-border bg-muted">
                        <span className="text-xl font-semibold text-fg">
                            {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                        </span>
                    </div>
                    <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium text-fg">{user?.name}</p>
                        <p className="truncate text-[13px] text-fg-muted">{user?.email}</p>
                    </div>
                </div>

                {/* Name */}
                <div>
                    <label htmlFor="settings-display-name" className="field-label">Display Name</label>
                    <input
                        id="settings-display-name"
                        type="text"
                        value={name}
                        onChange={e => setName(e.target.value)}
                        className="input max-w-md"
                        placeholder="Your name"
                    />
                </div>

                {/* Email (read-only) */}
                <div>
                    <p className="field-label">Email</p>
                    <div className="flex h-10 max-w-md items-center gap-2 rounded-md border border-border bg-muted px-3 text-sm text-fg-muted">
                        <Mail className="h-4 w-4 shrink-0 text-fg-subtle" />
                        <span className="truncate">{user?.email}</span>
                        <span className="ml-auto shrink-0 text-xs text-fg-subtle">Cannot be changed</span>
                    </div>
                </div>

                {/* Plan badge */}
                <div>
                    <p className="field-label">Plan</p>
                    {user?.isPaidPlan ? (
                        <span className="badge badge-amber">
                            <Crown /> {user.planName}
                        </span>
                    ) : (
                        <p className="text-sm text-fg">
                            {user?.planName || 'Free'} plan
                            {user?.maxProjects != null && (
                                <> — <span className="tabular">{user?.projectCount || 0}/{user.maxProjects}</span> projects used</>
                            )}
                        </p>
                    )}
                </div>
            </div>

            {/* Save */}
            <div className="card-footer flex items-center justify-end">
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={isSaving || name.trim() === user?.name}
                    className="btn btn-primary btn-sm"
                >
                    {isSaving ? <Loader className="animate-spin" /> : <Save />}
                    Save Changes
                </button>
            </div>
        </section>
    );
};

// ===========================================
// TEAM SECTION
// ===========================================
const TeamSection = () => {
    const [org, setOrg] = useState(null);
    const [loading, setLoading] = useState(true);
    const [inviteEmail, setInviteEmail] = useState('');
    const [isInviting, setIsInviting] = useState(false);
    const [message, setMessage] = useState(null);
    const [editingName, setEditingName] = useState(false);
    const [orgName, setOrgName] = useState('');

    useEffect(() => {
        loadOrg();
    }, []);

    const loadOrg = async () => {
        try {
            setLoading(true);
            const data = await organizationsApi.getMine();
            setOrg(data.organization);
            setOrgName(data.organization.name);
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setLoading(false);
        }
    };

    const handleInvite = async (e) => {
        e.preventDefault();
        if (!inviteEmail.trim()) return;

        try {
            setIsInviting(true);
            await organizationsApi.inviteMember(inviteEmail.trim());
            setMessage({ type: 'success', text: `Invitation sent to ${inviteEmail}` });
            setInviteEmail('');
            loadOrg();
            setTimeout(() => setMessage(null), 4000);
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        } finally {
            setIsInviting(false);
        }
    };

    const handleCancelInvite = async (email) => {
        try {
            await organizationsApi.cancelInvite(email);
            setMessage({ type: 'success', text: 'Invitation cancelled' });
            loadOrg();
            setTimeout(() => setMessage(null), 3000);
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        }
    };

    const handleRemoveMember = async (memberId, memberName) => {
        if (!confirm(`Remove ${memberName} from the team?`)) return;
        try {
            await organizationsApi.removeMember(memberId);
            setMessage({ type: 'success', text: `${memberName} removed from team` });
            loadOrg();
            setTimeout(() => setMessage(null), 3000);
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        }
    };

    const handleUpdateName = async () => {
        if (!orgName.trim()) return;
        try {
            await organizationsApi.updateMine({ name: orgName.trim() });
            setEditingName(false);
            loadOrg();
        } catch (err) {
            setMessage({ type: 'error', text: err.message });
        }
    };

    if (loading) {
        return (
            <div className="card flex min-h-[300px] items-center justify-center" role="status">
                <span className="spinner h-5 w-5" aria-hidden="true" />
                <span className="sr-only">Loading team…</span>
            </div>
        );
    }

    return (
        <div className="animate-in space-y-6">
            <Message message={message} />

            {/* Organization Info */}
            <section className="card">
                <CardHeader
                    title="Organization"
                    description="The team that shares your projects."
                />

                {/* Org Name */}
                <div className="p-5">
                    {editingName ? (
                        <>
                            <label htmlFor="settings-team-name" className="field-label">Team Name</label>
                            <input
                                id="settings-team-name"
                                type="text"
                                value={orgName}
                                onChange={e => setOrgName(e.target.value)}
                                className="input max-w-md"
                            />
                        </>
                    ) : (
                        <>
                            <p className="field-label">Team Name</p>
                            <div className="flex h-10 max-w-md items-center gap-2 rounded-md border border-border bg-bg-subtle px-3 text-sm">
                                <Building2 className="h-4 w-4 shrink-0 text-fg-subtle" />
                                <span className="truncate font-medium text-fg">{org?.name}</span>
                            </div>
                        </>
                    )}
                </div>

                <div className="card-footer flex items-center justify-end gap-2">
                    {editingName ? (
                        <>
                            <button
                                type="button"
                                onClick={() => { setEditingName(false); setOrgName(org?.name || ''); }}
                                className="btn btn-ghost btn-sm"
                            >
                                <X />
                                Cancel
                            </button>
                            <button type="button" onClick={handleUpdateName} className="btn btn-primary btn-sm">
                                <Check />
                                Save
                            </button>
                        </>
                    ) : (
                        <button type="button" onClick={() => setEditingName(true)} className="btn btn-secondary btn-sm">
                            <Edit2 />
                            Edit
                        </button>
                    )}
                </div>
            </section>

            {/* Members */}
            <section className="card">
                <CardHeader
                    title="Team Members"
                    description="People with access to your organization."
                    action={
                        <span className="badge badge-outline tabular shrink-0">
                            {org?.memberCount || 0}/{org?.maxMembers || 2}
                        </span>
                    }
                />

                <ul className="divide-y divide-border">
                    {org?.members?.map(member => (
                        <li key={member.id} className="flex items-center gap-3 px-5 py-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-muted">
                                <span className="text-sm font-semibold text-fg">
                                    {member.name?.charAt(0)?.toUpperCase() || '?'}
                                </span>
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-fg">
                                    {member.name} {member.isCurrentUser && <span className="text-xs font-normal text-fg-subtle">(you)</span>}
                                </p>
                                <p className="truncate text-[13px] text-fg-muted">{member.email}</p>
                            </div>
                            <span className={`badge capitalize ${member.role === 'owner' ? 'badge-amber' : ''}`}>
                                {member.role}
                            </span>
                            {!member.isCurrentUser && member.role !== 'owner' && (
                                <button
                                    type="button"
                                    onClick={() => handleRemoveMember(member.id, member.name)}
                                    aria-label={`Remove ${member.name}`}
                                    title="Remove member"
                                    className="btn btn-danger-ghost btn-sm btn-icon"
                                >
                                    <Trash2 />
                                </button>
                            )}
                        </li>
                    ))}
                </ul>

                {/* Pending Invites */}
                {org?.pendingInvites?.length > 0 && (
                    <div className="border-t border-border">
                        <h3 className="label-mono bg-bg-subtle px-5 py-2.5">Pending Invitations</h3>
                        <ul className="divide-y divide-border border-t border-border">
                            {org.pendingInvites.map((inv, idx) => (
                                <li key={idx} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                                    <Mail className="h-4 w-4 shrink-0 text-fg-subtle" />
                                    <span className="min-w-0 flex-1 truncate text-fg">{inv.email}</span>
                                    <span className="shrink-0 text-xs text-fg-subtle">
                                        Expires {new Date(inv.expiresAt).toLocaleDateString()}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => handleCancelInvite(inv.email)}
                                        aria-label={`Cancel invitation for ${inv.email}`}
                                        title="Cancel invitation"
                                        className="btn btn-ghost btn-sm btn-icon"
                                    >
                                        <X />
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </section>

            {/* Invite Form */}
            {org?.canAddMember && (
                <form onSubmit={handleInvite} className="card">
                    <CardHeader
                        title="Invite a team member"
                        description="They will receive an email invitation to join your team."
                    />
                    <div className="p-5">
                        <label htmlFor="settings-invite-email" className="field-label">Email</label>
                        <input
                            id="settings-invite-email"
                            type="email"
                            value={inviteEmail}
                            onChange={e => setInviteEmail(e.target.value)}
                            placeholder="colleague@company.com"
                            className="input max-w-md"
                        />
                    </div>
                    <div className="card-footer flex items-center justify-between gap-4">
                        <p className="text-[13px] text-fg-muted">Maximum {org.maxMembers} members per team</p>
                        <button
                            type="submit"
                            disabled={isInviting || !inviteEmail.trim()}
                            className="btn btn-primary btn-sm"
                        >
                            {isInviting ? <Loader className="animate-spin" /> : <Plus />}
                            Invite
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
};

export default SettingsPage;
