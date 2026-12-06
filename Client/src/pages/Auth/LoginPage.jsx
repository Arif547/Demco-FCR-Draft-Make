// src/pages/Auth/LoginPage.jsx - Login Page
import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { LogIn, Mail, Lock, Eye, EyeOff, AlertCircle, Loader, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import Logo from '../../components/ui/Logo';
import ThemeSwitcher from '../../components/ui/ThemeSwitcher';

const GoogleIcon = () => (
    <svg viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
);

const LoginPage = () => {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [resetSent, setResetSent] = useState(false);
    const [searchParams] = useSearchParams();
    // /login?reset=1 opens the reset form (used by an expired reset link)
    const [showResetForm, setShowResetForm] = useState(searchParams.get('reset') === '1');
    const [resetEmail, setResetEmail] = useState('');

    const { signInWithEmail, signInWithGoogle, sendResetEmail } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    // Send the user back to the page ProtectedRoute redirected them from
    const redirectTo = location.state?.from?.pathname || '/';

    const handleEmailLogin = async (e) => {
        e.preventDefault();
        if (!email.trim() || !password.trim()) {
            setError('Please enter both email and password.');
            return;
        }

        try {
            setIsLoading(true);
            setError('');
            await signInWithEmail(email, password);
            navigate(redirectTo, { replace: true });
        } catch (err) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleGoogleLogin = async () => {
        try {
            setIsLoading(true);
            setError('');
            await signInWithGoogle();
            navigate(redirectTo, { replace: true });
        } catch (err) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    const handlePasswordReset = async (e) => {
        e.preventDefault();
        if (!resetEmail.trim()) {
            setError('Please enter your email address.');
            return;
        }

        try {
            setIsLoading(true);
            setError('');
            await sendResetEmail(resetEmail);
            setResetSent(true);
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
                    {/* Error message */}
                    {error && (
                        <div className="note note-error mb-6" role="alert">
                            <AlertCircle />
                            <p>{error}</p>
                        </div>
                    )}

                    {/* Password Reset Form */}
                    {showResetForm ? (
                        <div>
                            {resetSent ? (
                                <div className="text-center">
                                    <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-full border border-border bg-bg-subtle">
                                        <Mail className="h-5 w-5 text-fg" />
                                    </div>
                                    <h1 className="heading-md mb-2">Reset email sent</h1>
                                    <p className="copy mb-8">Check your inbox for the password reset link.</p>
                                    <button
                                        type="button"
                                        onClick={() => { setShowResetForm(false); setResetSent(false); }}
                                        className="btn btn-secondary w-full"
                                    >
                                        <ArrowLeft />
                                        Back to login
                                    </button>
                                </div>
                            ) : (
                                <form onSubmit={handlePasswordReset}>
                                    <h1 className="heading-md mb-2 text-center">Reset your password</h1>
                                    <p className="copy mb-8 text-center">Enter your email to receive a reset link.</p>

                                    <div className="mb-4">
                                        <label htmlFor="reset-email" className="field-label">Email</label>
                                        <div className="relative">
                                            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                                            <input
                                                id="reset-email"
                                                type="email"
                                                value={resetEmail}
                                                onChange={(e) => setResetEmail(e.target.value)}
                                                placeholder="you@example.com"
                                                className="input input-with-icon"
                                                autoComplete="email"
                                            />
                                        </div>
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={isLoading}
                                        className="btn btn-primary w-full"
                                    >
                                        {isLoading ? <Loader className="animate-spin" /> : <Mail />}
                                        Send reset link
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => setShowResetForm(false)}
                                        className="btn btn-ghost mt-2 w-full"
                                    >
                                        <ArrowLeft />
                                        Back to login
                                    </button>
                                </form>
                            )}
                        </div>
                    ) : (
                        <>
                            <h1 className="heading-md mb-8 text-center">Log in to FCRDEMCO</h1>

                            {/* Google Sign In */}
                            <button
                                type="button"
                                onClick={handleGoogleLogin}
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

                            {/* Email/Password Form */}
                            <form onSubmit={handleEmailLogin}>
                                <div className="mb-4">
                                    <label htmlFor="login-email" className="field-label">Email</label>
                                    <div className="relative">
                                        <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                                        <input
                                            id="login-email"
                                            type="email"
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            placeholder="you@example.com"
                                            className="input input-with-icon"
                                            autoComplete="email"
                                        />
                                    </div>
                                </div>

                                <div className="mb-6">
                                    <div className="flex items-center justify-between">
                                        <label htmlFor="login-password" className="field-label">Password</label>
                                        {/* Forgot password */}
                                        <button
                                            type="button"
                                            onClick={() => { setShowResetForm(true); setResetEmail(email); }}
                                            className="mb-1.5 text-[13px] text-fg-muted transition-colors hover:text-fg hover:underline"
                                        >
                                            Forgot password?
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                                        <input
                                            id="login-password"
                                            type={showPassword ? 'text' : 'password'}
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="••••••••"
                                            className="input input-with-icon pr-11"
                                            autoComplete="current-password"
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

                                {/* Submit */}
                                <button
                                    type="submit"
                                    disabled={isLoading}
                                    className="btn btn-primary w-full"
                                >
                                    {isLoading ? <Loader className="animate-spin" /> : <LogIn />}
                                    Log in
                                </button>
                            </form>

                            {/* Register link */}
                            <p className="mt-8 text-center text-sm text-fg-muted">
                                Don't have an account?{' '}
                                <Link to="/register" className="font-medium text-fg hover:underline">
                                    Sign up
                                </Link>
                            </p>
                        </>
                    )}
                </div>
            </main>

            {/* Footer */}
            <footer className="relative px-6 py-6 text-center text-xs text-fg-subtle">
                FCR Draft Generator by Mahabubul Alam Arif
            </footer>
        </div>
    );
};

export default LoginPage;
