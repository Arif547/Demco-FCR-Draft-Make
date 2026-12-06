// src/pages/Auth/RegisterPage.jsx - Registration Page
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { UserPlus, Mail, Lock, User, Eye, EyeOff, AlertCircle, Loader, CheckCircle, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Logo from '../../components/ui/Logo';
import ThemeSwitcher from '../../components/ui/ThemeSwitcher';
import useSiteConfig from '../../hooks/useSiteConfig';

const GoogleIcon = () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
);

const iconClass = 'pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle';

const RegisterPage = () => {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    const { signUpWithEmail, signInWithGoogle } = useAuth();
    const { site } = useSiteConfig();
    const closed = site?.signupsOpen === false;
    const navigate = useNavigate();

    const passwordChecks = {
        length: password.length >= 6,
        match: password === confirmPassword && confirmPassword.length > 0,
    };

    const handleRegister = async (e) => {
        e.preventDefault();

        if (!name.trim()) {
            setError('Please enter your name.');
            return;
        }
        if (!email.trim()) {
            setError('Please enter your email.');
            return;
        }
        if (!passwordChecks.length) {
            setError('Password must be at least 6 characters.');
            return;
        }
        if (!passwordChecks.match) {
            setError('Passwords do not match.');
            return;
        }

        try {
            setIsLoading(true);
            setError('');
            await signUpWithEmail(email, password, name.trim());
            navigate('/');
        } catch (err) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleSignUp = async () => {
        try {
            setIsLoading(true);
            setError('');
            await signInWithGoogle();
            navigate('/');
        } catch (err) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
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
                <div className="animate-in w-full max-w-sm">
                    <div className="mb-8 text-center">
                        <h1 className="heading-md mb-2">Create your account</h1>
                        <p className="copy">Start generating FCR documents faster</p>
                    </div>

                    {/* Error */}
                    {error && (
                        <div className="note note-error mb-6" role="alert">
                            <AlertCircle />
                            <p>{error}</p>
                        </div>
                    )}

                    {/* Google Sign Up */}
                    <button
                        type="button"
                        onClick={handleGoogleSignUp}
                        disabled={isLoading}
                        className="btn btn-secondary w-full"
                    >
                        <GoogleIcon />
                        Continue with Google
                    </button>

                    {/* Divider */}
                    <div className="my-6 flex items-center gap-3">
                        <hr className="divider flex-1" />
                        <span className="text-xs text-fg-subtle">or</span>
                        <hr className="divider flex-1" />
                    </div>

                    {/* Registration Form */}
                    <form onSubmit={handleRegister}>
                        {/* Name */}
                        <div className="mb-4">
                            <label htmlFor="register-name" className="field-label">Full Name</label>
                            <div className="relative">
                                <User className={iconClass} />
                                <input
                                    id="register-name"
                                    type="text"
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    placeholder="Mahabubul Alam"
                                    className="input input-with-icon"
                                    autoComplete="name"
                                />
                            </div>
                        </div>

                        {/* Email */}
                        <div className="mb-4">
                            <label htmlFor="register-email" className="field-label">Email</label>
                            <div className="relative">
                                <Mail className={iconClass} />
                                <input
                                    id="register-email"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="you@example.com"
                                    className="input input-with-icon"
                                    autoComplete="email"
                                />
                            </div>
                        </div>

                        {/* Password */}
                        <div className="mb-4">
                            <label htmlFor="register-password" className="field-label">Password</label>
                            <div className="relative">
                                <Lock className={iconClass} />
                                <input
                                    id="register-password"
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Min. 6 characters"
                                    className="input input-with-icon pr-11"
                                    autoComplete="new-password"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                    aria-pressed={showPassword}
                                    className="btn btn-ghost btn-sm btn-icon absolute right-1 top-1/2 -translate-y-1/2"
                                >
                                    {showPassword ? <EyeOff /> : <Eye />}
                                </button>
                            </div>
                        </div>

                        {/* Confirm Password */}
                        <div className="mb-4">
                            <label htmlFor="register-confirm-password" className="field-label">Confirm Password</label>
                            <div className="relative">
                                <Lock className={iconClass} />
                                <input
                                    id="register-confirm-password"
                                    type={showPassword ? 'text' : 'password'}
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="Repeat password"
                                    className="input input-with-icon"
                                    autoComplete="new-password"
                                />
                            </div>
                        </div>

                        {/* Password strength indicators */}
                        {password.length > 0 && (
                            <ul className="mb-6 space-y-1.5" aria-live="polite">
                                <li className={`flex items-center gap-2 text-xs ${passwordChecks.length ? 'text-success' : 'text-fg-subtle'}`}>
                                    <CheckCircle className="h-3.5 w-3.5" />
                                    At least 6 characters
                                </li>
                                {confirmPassword.length > 0 && (
                                    <li className={`flex items-center gap-2 text-xs ${passwordChecks.match ? 'text-success' : 'text-danger'}`}>
                                        <CheckCircle className="h-3.5 w-3.5" />
                                        Passwords match
                                    </li>
                                )}
                            </ul>
                        )}

                        {/* Submit */}
                        {closed && (
                            <div className="note note-warning" role="status">
                                <AlertCircle />
                                <span>New sign-ups are closed at the moment. If you already have an account, <Link to="/login" className="underline">log in</Link>.</span>
                            </div>
                        )}
                        <button
                            type="submit"
                            disabled={isLoading || closed}
                            className="btn btn-primary mt-2 w-full"
                        >
                            {isLoading ? <Loader className="animate-spin" /> : <UserPlus />}
                            Create account
                        </button>
                    </form>

                    {/* Free plan notice */}
                    <div className="note mt-4 text-[13px] text-fg-muted">
                        <Sparkles />
                        <p>
                            Start with <strong className="font-medium text-fg">2 free projects</strong>. Upgrade anytime for unlimited access.
                        </p>
                    </div>

                    {/* Login link */}
                    <p className="mt-8 text-center text-sm text-fg-muted">
                        Already have an account?{' '}
                        <Link to="/login" className="font-medium text-fg hover:underline">
                            Log in
                        </Link>
                    </p>
                </div>
            </main>

            {/* Footer */}
            <footer className="relative px-6 py-6 text-center text-xs text-fg-subtle">
                By creating an account, you agree to our Terms of Service
            </footer>
        </div>
    );
};

export default RegisterPage;
