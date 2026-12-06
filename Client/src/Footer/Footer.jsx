import React from 'react';
import { Link } from 'react-router';
import Logo from '../components/ui/Logo';
import ThemeSwitcher from '../components/ui/ThemeSwitcher';

const columns = [
    {
        title: 'Product',
        links: [
            { label: 'Home', to: '/' },
            { label: 'PO Processor', to: '/po-processor' },
            { label: 'FCR Draft', to: '/fcr-draft' },
            { label: 'Projects', to: '/projects' },
            { label: 'Settings', to: '/settings' },
        ],
    },
    {
        title: 'Account',
        links: [
            { label: 'Log in', to: '/login' },
            { label: 'Sign up', to: '/register' },
        ],
    },
    {
        title: 'Author',
        links: [
            { label: 'Portfolio', href: 'https://mahabubul-alam.netlify.app/' },
            { label: 'Contact', href: 'mailto:contact@fcrdemco.com' },
        ],
    },
];

const Footer = () => {
    const year = new Date().getFullYear();

    return (
        <footer className="border-t border-border bg-bg-subtle">
            <div className="container-page grid gap-10 py-14 md:grid-cols-[1.5fr_repeat(3,1fr)]">
                <div className="space-y-4">
                    <Logo />
                    <p className="copy max-w-xs">
                        Turn export spreadsheets into formatted FCR entries — process, copy and track every box.
                    </p>
                </div>

                {columns.map((col) => (
                    <div key={col.title}>
                        <h3 className="mb-4 text-sm font-medium text-fg">{col.title}</h3>
                        <ul className="space-y-2.5">
                            {col.links.map((l) => (
                                <li key={l.label}>
                                    {l.to ? (
                                        <Link to={l.to} className="text-sm text-fg-muted transition-colors hover:text-fg">
                                            {l.label}
                                        </Link>
                                    ) : (
                                        <a
                                            href={l.href}
                                            target={l.href.startsWith('http') ? '_blank' : undefined}
                                            rel="noopener noreferrer"
                                            className="text-sm text-fg-muted transition-colors hover:text-fg"
                                        >
                                            {l.label}
                                        </a>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>

            <div className="border-t border-border">
                <div className="container-page flex flex-col items-start justify-between gap-4 py-6 sm:flex-row sm:items-center">
                    <p className="text-[13px] text-fg-muted">
                        © {year} FCRDEMCO. Built by{' '}
                        <a
                            href="https://mahabubul-alam.netlify.app/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-fg underline-offset-4 hover:underline"
                        >
                            Mahabubul Alam
                        </a>
                        .
                    </p>
                    <ThemeSwitcher />
                </div>
            </div>
        </footer>
    );
};

export default Footer;
