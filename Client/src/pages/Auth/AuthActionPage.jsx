// src/pages/Auth/AuthActionPage.jsx - the pages behind the links in Firebase emails, on our own site:
// reset password, verify email, undo an email change. Set the email templates' action URL to <site>/auth/action.
import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import {
    AlertCircle, ArrowLeft, Check, Eye, EyeOff, Loader, Lock, Mail,
} from 'lucide-react';
import {
    applyEmailAction, checkResetCode, emailOfActionCode, finishPasswordReset,
} from '../../config/firebase';
import Logo from '../../components/ui/Logo';
import ThemeSwitcher from '../../components/ui/ThemeSwitcher';

const MIN_PASSWORD = 6;

const errorText = (err) => {
    switch (err?.code) {
        case 'auth/expired-action-code': return 'This link has expired. Ask for a new one.';
        case 'auth/invalid-action-code': return 'This link is not valid, or it was already used. Ask for a new one.';
        case 'auth/user-disabled': return 'This account has been disabled.';
        case 'auth/user-not-found': return 'There is no account for this link any more.';
        case 'auth/weak-password': return `Choose a password with at least ${MIN_PASSWORD} characters.`;
        case 'auth/network-request-failed': return 'No connection. Check your internet and try again.';
        default: return 'Something went wrong. Please try again.';
    }
};

const Shell = ({ children }) => (
    <div className="relative flex min-h-screen flex-col bg-bg text-fg">
        <div
            className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black,transparent_65%)]"
            aria-hidden="true"
        />
        <header className="relative flex h-16 items-center justify-between px-6">
            <Logo />
            <ThemeSwitcher />
        </header>
        <main className="relative flex flex-1 items-center justify-center px-6 py-12">
            <div className="animate-in w-full max-w-sm">{children}</div>
        </main>
    </div>
);

const Result = ({ ok, title, text, children }) => (
    <div className="text-center">
        <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-bg-subtle">
            {ok ? <Check className="h-5 w-5 text-success" aria-hidden="true" /> : <AlertCircle className="h-5 w-5 text-danger" aria-hidden="true" />}
        </div>
        <h1 className="heading-md mb-2">{title}</h1>
        <p className="copy mb-8">{text}</p>
        {children}
    </div>
);

/** New password form for a reset link */
const ResetPassword = ({ code }) => {
    const navigate = useNavigate();
    const [status, setStatus] = useState('checking'); // checking | form | done | bad
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [show, setShow] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;
        checkResetCode(code)
            .then((e) => { if (active) { setEmail(e); setStatus('form'); } })
            .catch((err) => { if (active) { setError(errorText(err)); setStatus('bad'); } });
        return () => { active = false; };
    }, [code]);

    const submit = async (e) => {
        e.preventDefault();
        if (password.length < MIN_PASSWORD) return setError(`Password must be at least ${MIN_PASSWORD} characters.`);
        if (password !== confirm) return setError('Passwords do not match.');
        setBusy(true);
        setError('');
        try {
            await finishPasswordReset(code, password);
            setStatus('done');
        } catch (err) {
            setError(errorText(err));
            if (err?.code === 'auth/expired-action-code' || err?.code === 'auth/invalid-action-code') setStatus('bad');
        } finally {
            setBusy(false);
        }
    };

    if (status === 'checking') {
        return <p className="flex items-center justify-center gap-2 text-sm text-fg-muted"><Loader className="h-4 w-4 animate-spin" /> Checking your link…</p>;
    }
    if (status === 'bad') {
        return (
            <Result title="Link not valid" text={error}>
                <button type="button" className="btn btn-primary w-full" onClick={() => navigate('/login?reset=1')}>Get a new link</button>
            </Result>
        );
    }
    if (status === 'done') {
        return (
            <Result ok title="Password changed" text="You can now log in with your new password.">
                <Link to="/login" className="btn btn-primary w-full">Log in</Link>
            </Result>
        );
    }

    return (
        <form onSubmit={submit} noValidate>
            <h1 className="heading-md mb-2 text-center">Choose a new password</h1>
            <p className="copy mb-8 text-center">for <span className="font-medium text-fg">{email}</span></p>

            {error && (
                <div className="note note-error mb-6" role="alert">
                    <AlertCircle aria-hidden="true" />
                    <p>{error}</p>
                </div>
            )}

            <div className="mb-4">
                <label htmlFor="new-password" className="field-label">New password</label>
                <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                    <input
                        id="new-password"
                        type={show ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="input input-with-icon pr-11"
                        autoComplete="new-password"
                        placeholder={`At least ${MIN_PASSWORD} characters`}
                    />
                    <button
                        type="button"
                        onClick={() => setShow(!show)}
                        aria-label={show ? 'Hide password' : 'Show password'}
                        aria-pressed={show}
                        className="btn btn-ghost btn-sm btn-icon absolute right-1 top-1/2 -translate-y-1/2"
                    >
                        {show ? <EyeOff /> : <Eye />}
                    </button>
                </div>
            </div>
            <div className="mb-6">
                <label htmlFor="confirm-password" className="field-label">Confirm password</label>
                <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                    <input
                        id="confirm-password"
                        type={show ? 'text' : 'password'}
                        value={confirm}
                        onChange={(e) => setConfirm(e.target.value)}
                        className="input input-with-icon"
                        autoComplete="new-password"
                    />
                </div>
            </div>

            <button type="submit" disabled={busy} className="btn btn-primary w-full">
                {busy ? <Loader className="animate-spin" /> : <Lock />} Change password
            </button>
            <Link to="/login" className="btn btn-ghost mt-2 w-full"><ArrowLeft /> Back to login</Link>
        </form>
    );
};

/** Verify email, or undo an email change: one click on the link does it */
const ApplyAction = ({ code, mode }) => {
    const [state, setState] = useState({ status: 'working', message: '' });

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                const email = mode === 'recoverEmail' ? await emailOfActionCode(code) : '';
                await applyEmailAction(code);
                if (active) setState({ status: 'ok', email });
            } catch (err) {
                if (active) setState({ status: 'bad', message: errorText(err) });
            }
        })();
        return () => { active = false; };
    }, [code, mode]);

    if (state.status === 'working') {
        return <p className="flex items-center justify-center gap-2 text-sm text-fg-muted"><Loader className="h-4 w-4 animate-spin" /> Just a moment…</p>;
    }
    if (state.status === 'bad') {
        return (
            <Result title="Link not valid" text={state.message}>
                <Link to="/login" className="btn btn-secondary w-full"><ArrowLeft /> Back to login</Link>
            </Result>
        );
    }
    return (
        <Result
            ok
            title={mode === 'verifyEmail' ? 'Email confirmed' : 'Email restored'}
            text={mode === 'verifyEmail'
                ? 'Thanks, your email address is confirmed.'
                : `Your email is back to ${state.email}. If you didn’t ask for the change, reset your password.`}
        >
            <Link to="/" className="btn btn-primary w-full">Go to FCRDEMCO</Link>
        </Result>
    );
};

const AuthActionPage = () => {
    const [params] = useSearchParams();
    const mode = params.get('mode');
    const code = params.get('oobCode');

    let body;
    if (!code) {
        body = (
            <Result title="Link not valid" text="This page opens from the link in an email. Ask for a new one if it didn’t work.">
                <Link to="/login" className="btn btn-secondary w-full"><Mail /> Back to login</Link>
            </Result>
        );
    } else if (mode === 'resetPassword') {
        body = <ResetPassword code={code} />;
    } else if (mode === 'verifyEmail' || mode === 'recoverEmail') {
        body = <ApplyAction code={code} mode={mode} />;
    } else {
        body = (
            <Result title="Link not supported" text="We can’t open this kind of link here.">
                <Link to="/login" className="btn btn-secondary w-full"><ArrowLeft /> Back to login</Link>
            </Result>
        );
    }
    return <Shell>{body}</Shell>;
};

export default AuthActionPage;
