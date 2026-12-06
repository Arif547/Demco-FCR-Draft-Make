// src/ErrorPage.jsx - Router error element (404 / unexpected errors)
import React, { useEffect } from 'react';
import { Link, isRouteErrorResponse, useRouteError } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import Logo from './components/ui/Logo';
import ThemeSwitcher from './components/ui/ThemeSwitcher';
import { reportError } from './utils/reportError';

const ErrorPage = () => {
    const error = useRouteError();
    const isNotFound = !error || (isRouteErrorResponse(error) && error.status === 404);
    const status = isRouteErrorResponse(error) ? error.status : isNotFound ? 404 : 500;

    // A missing page is not a bug; anything else is
    useEffect(() => {
        if (!isNotFound && !isRouteErrorResponse(error)) reportError(error);
    }, [error, isNotFound]);

    return (
        <div className="relative flex min-h-screen flex-col bg-bg text-fg">
            <div
                className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black,transparent_65%)]"
                aria-hidden="true"
            />

            <header className="relative flex h-16 items-center justify-between px-6">
                <Logo />
                <ThemeSwitcher />
            </header>

            <main className="relative flex flex-1 items-center justify-center px-6 py-16">
                <div className="animate-in flex max-w-md flex-col items-center text-center">
                    <p className="label-mono mb-6">Error {status}</p>
                    <h1 className="heading-xl mb-3">
                        {isNotFound ? 'Page not found' : 'Oops! Something went wrong.'}
                    </h1>
                    <p className="copy-lg mb-10">
                        {isNotFound
                            ? 'The page you are looking for does not exist or has been moved.'
                            : 'An unexpected error occurred while loading this page.'}
                    </p>
                    <Link to="/" className="btn btn-primary">
                        <ArrowLeft />
                        Back to home
                    </Link>
                </div>
            </main>
        </div>
    );
};

export default ErrorPage;
