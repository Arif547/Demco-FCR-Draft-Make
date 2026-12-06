// src/pages/Settings/SecuritySection.jsx - how you sign in, email check, change or reset your password, log out
import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { AlertCircle, Check, Eye, EyeOff, KeyRound, Loader, LogOut, Mail, MailCheck, Send } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { changePassword, resetPassword, sendVerification, signInMethods } from '../../config/firebase';

const METHOD_LABELS = { password: 'Email & password', 'google.com': 'Google' };

const errorText = (err) => {
    switch (err?.code) {
        case 'auth/wrong-password':
        case 'auth/invalid-credential':
        case 'auth/invalid-login-credentials':
            return 'Your current password is wrong.';
        case 'auth/weak-password':
        case 'auth/password-does-not-meet-requirements':
            return 'Choose a stronger password: at least 6 characters, longer is safer.';
        case 'auth/too-many-requests':
            return 'Too many tries. Wait a few minutes and try again.';
        case 'auth/requires-recent-login':
            return 'For your safety, log out and log in again, then change your password.';
        case 'auth/network-request-failed':
            return 'Network error. Check your connection and try again.';
        default:
            return err?.message || 'Something went wrong. Please try again.';
    }
};

const Note = ({ message }) =>
    message ? (
        <div className={`note ${message.type === 'success' ? 'note-success' : 'note-error'}`} role={message.type === 'success' ? 'status' : 'alert'}>
            {message.type === 'success' ? <Check aria-hidden="true" /> : <AlertCircle aria-hidden="true" />}
            <span>{message.text}</span>
        </div>
    ) : null;

const PasswordInput = ({ id, label, value, onChange, show, autoComplete, hint }) => (
    <div>
        <label htmlFor={id} className="field-label">{label}</label>
        <input
            id={id}
            type={show ? 'text' : 'password'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            autoComplete={autoComplete}
            required
            className="input"
        />
        {hint && <p className="mt-1 text-[12px] text-fg-subtle">{hint}</p>}
    </div>
);

const fmtWhen = (t) =>
    t ? new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—';

/** Change password (email/password accounts), or get a link by email */
const PasswordCard = ({ email, hasPassword }) => {
    const [current, setCurrent] = useState('');
    const [next, setNext] = useState('');
    const [confirm, setConfirm] = useState('');
    const [show, setShow] = useState(false);
    const [saving, setSaving] = useState(false);
    const [sending, setSending] = useState(false);
    const [message, setMessage] = useState(null);

    const mismatch = confirm.length > 0 && next !== confirm;
    const tooShort = next.length > 0 && next.length < 6;
    const same = next.length > 0 && next === current;

    const submit = async (e) => {
        e.preventDefault();
        if (mismatch || tooShort || same) return;
        setSaving(true);
        setMessage(null);
        try {
            await changePassword(current, next);
            setCurrent('');
            setNext('');
            setConfirm('');
            setMessage({ type: 'success', text: 'Password changed. Use the new one next time you log in.' });
        } catch (err) {
            setMessage({ type: 'error', text: errorText(err) });
        } finally {
            setSaving(false);
        }
    };

    const sendLink = async () => {
        setSending(true);
        setMessage(null);
        try {
            await resetPassword(email);
            setMessage({
                type: 'success',
                text: `We sent a link to ${email}. Open it to ${hasPassword ? 'choose a new password' : 'set a password'}. Check spam if you don’t see it.`,
            });
        } catch (err) {
            setMessage({ type: 'error', text: errorText(err) });
        } finally {
            setSending(false);
        }
    };

    return (
        <section className="card" aria-labelledby="password-title">
            <div className="card-header">
                <h2 id="password-title" className="heading-sm">Password</h2>
                <p className="copy mt-1">
                    {hasPassword
                        ? 'Change the password you use to log in with your email.'
                        : 'You log in with Google, so your password is your Google password. You can also set a password to log in with your email.'}
                </p>
            </div>

            <div className="space-y-4 p-5">
                <Note message={message} />

                {hasPassword && (
                    <form onSubmit={submit} className="max-w-md space-y-4">
                        <PasswordInput id="pw-current" label="Current password" value={current} onChange={setCurrent} show={show} autoComplete="current-password" />
                        <PasswordInput
                            id="pw-new"
                            label="New password"
                            value={next}
                            onChange={setNext}
                            show={show}
                            autoComplete="new-password"
                            hint={same ? 'The new password is the same as the current one.' : 'At least 6 characters. Longer is safer.'}
                        />
                        <PasswordInput
                            id="pw-confirm"
                            label="Repeat new password"
                            value={confirm}
                            onChange={setConfirm}
                            show={show}
                            autoComplete="new-password"
                            hint={mismatch ? 'The two new passwords don’t match.' : null}
                        />
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="submit"
                                disabled={saving || !current || !next || !confirm || mismatch || tooShort || same}
                                className="btn btn-primary btn-sm"
                            >
                                {saving ? <Loader className="animate-spin" /> : <KeyRound />}
                                {saving ? 'Changing…' : 'Change password'}
                            </button>
                            <button type="button" onClick={() => setShow((v) => !v)} className="btn btn-ghost btn-sm">
                                {show ? <EyeOff /> : <Eye />} {show ? 'Hide' : 'Show'} passwords
                            </button>
                        </div>
                    </form>
                )}

                <div className={hasPassword ? 'border-t border-border pt-4' : ''}>
                    {hasPassword && <p className="mb-2 text-sm text-fg-muted">Forgot your current password?</p>}
                    <button type="button" onClick={sendLink} disabled={sending} className="btn btn-secondary btn-sm">
                        {sending ? <Loader className="animate-spin" /> : <Send />}
                        {hasPassword ? 'Email me a reset link' : 'Email me a link to set a password'}
                    </button>
                </div>
            </div>
        </section>
    );
};

const SecuritySection = () => {
    const { user, firebaseUser, signOut } = useAuth();
    const navigate = useNavigate();
    const [verifySent, setVerifySent] = useState(null); // null | 'sending' | 'sent' | error text

    const methods = signInMethods(firebaseUser);
    const hasPassword = methods.includes('password');
    const email = firebaseUser?.email || user?.email || '';
    const verified = Boolean(firebaseUser?.emailVerified);

    const verify = async () => {
        setVerifySent('sending');
        try {
            await sendVerification();
            setVerifySent('sent');
        } catch (err) {
            setVerifySent(errorText(err));
        }
    };

    const logOut = async () => {
        await signOut();
        navigate('/login');
    };

    return (
        <div className="animate-in space-y-6">
            <section className="card" aria-labelledby="signin-title">
                <div className="card-header">
                    <h2 id="signin-title" className="heading-sm">Sign-in</h2>
                    <p className="copy mt-1">How you log in to FCRDEMCO.</p>
                </div>
                <dl className="divide-y divide-border text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                        <dt className="text-fg-muted">Log in with</dt>
                        <dd className="flex flex-wrap gap-1.5">
                            {methods.length === 0 && <span className="text-fg-subtle">—</span>}
                            {methods.map((m) => (
                                <span key={m} className="badge badge-outline">{METHOD_LABELS[m] || m}</span>
                            ))}
                        </dd>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                        <dt className="text-fg-muted">Email</dt>
                        <dd className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                            <span className="truncate">{email}</span>
                            {verified ? (
                                <span className="badge badge-green"><MailCheck /> Verified</span>
                            ) : (
                                <span className="badge badge-amber"><Mail /> Not verified</span>
                            )}
                        </dd>
                    </div>
                    {!verified && hasPassword && (
                        <div className="px-5 py-3">
                            {verifySent === 'sent' ? (
                                <p className="flex items-center gap-2 text-success"><Check className="h-4 w-4" aria-hidden="true" /> Link sent to {email}. Open it, then refresh this page.</p>
                            ) : (
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-fg-muted">Confirm your email so you can always reset your password.</p>
                                    <button type="button" onClick={verify} disabled={verifySent === 'sending'} className="btn btn-secondary btn-sm">
                                        {verifySent === 'sending' ? <Loader className="animate-spin" /> : <Send />} Send confirmation email
                                    </button>
                                    {verifySent && verifySent !== 'sending' && <p className="w-full text-[12px] text-danger" role="alert">{verifySent}</p>}
                                </div>
                            )}
                        </div>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                        <dt className="text-fg-muted">Last log in</dt>
                        <dd className="tabular">{fmtWhen(firebaseUser?.metadata?.lastSignInTime)}</dd>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                        <dt className="text-fg-muted">Account created</dt>
                        <dd className="tabular">{fmtWhen(firebaseUser?.metadata?.creationTime || user?.createdAt)}</dd>
                    </div>
                </dl>
            </section>

            <PasswordCard email={email} hasPassword={hasPassword} />

            <section className="card" aria-labelledby="logout-title">
                <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                    <div>
                        <h2 id="logout-title" className="heading-sm">Log out</h2>
                        <p className="copy mt-1">Log out of FCRDEMCO in this browser.</p>
                    </div>
                    <button type="button" onClick={logOut} className="btn btn-secondary btn-sm">
                        <LogOut /> Log out
                    </button>
                </div>
            </section>
        </div>
    );
};

export default SecuritySection;
