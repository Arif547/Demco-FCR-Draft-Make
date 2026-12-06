import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router';
import { LogOut, Settings, Crown, Menu, X, ChevronDown, Search, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Logo from '../components/ui/Logo';
import ThemeSwitcher from '../components/ui/ThemeSwitcher';
import { useCommands, MOD_KEY } from '../context/commands';

const navClass = ({ isActive }) =>
    `rounded-md px-3 py-1.5 text-sm transition-colors ${
        isActive ? 'text-fg' : 'text-fg-muted hover:text-fg hover:bg-muted'
    }`;

const UserMenu = ({ user, signOut }) => {
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        if (!open) return;
        const onDown = (e) => {
            if (ref.current && !ref.current.contains(e.target)) setOpen(false);
        };
        const onKey = (e) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const initial = user?.name?.charAt(0)?.toUpperCase() || 'U';

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                aria-haspopup="menu"
                className="flex items-center gap-1.5 rounded-full p-0.5 pr-1.5 transition-colors hover:bg-muted"
            >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-neutral-200 to-neutral-400 text-xs font-semibold text-neutral-900 dark:from-neutral-600 dark:to-neutral-800 dark:text-white">
                    {initial}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-fg-subtle" />
            </button>

            {open && (
                <div role="menu" className="menu-panel animate-in absolute right-0 top-full z-50 mt-2">
                    <div className="px-2.5 pb-2 pt-1.5">
                        <p className="truncate text-sm font-medium text-fg">{user?.name}</p>
                        <p className="truncate text-[13px] text-fg-muted">{user?.email}</p>
                    </div>
                    <div className="mx-2.5 mb-1.5 flex items-center justify-between">
                        <span className="text-[13px] text-fg-muted">Plan</span>
                        {user?.isPaidPlan ? (
                            <span className="badge badge-amber"><Crown /> {user.planName}</span>
                        ) : (
                            <span className="badge">{user?.planName || 'Free'}</span>
                        )}
                    </div>
                    <hr className="divider my-1.5" />
                    <Link to="/settings" role="menuitem" className="menu-item" onClick={() => setOpen(false)}>
                        <Settings /> Settings
                    </Link>
                    {user?.isAdmin && (
                        <Link to="/admin" role="menuitem" className="menu-item" onClick={() => setOpen(false)}>
                            <Shield /> Admin dashboard
                        </Link>
                    )}
                    <div className="flex items-center justify-between px-2.5 py-1.5">
                        <span className="text-sm text-fg-muted">Theme</span>
                        <ThemeSwitcher />
                    </div>
                    <hr className="divider my-1.5" />
                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                            setOpen(false);
                            signOut();
                        }}
                        className="menu-item"
                    >
                        <LogOut /> Sign out
                    </button>
                </div>
            )}
        </div>
    );
};

const Header = () => {
    const { user, isAuthenticated, signOut } = useAuth();
    const [mobileOpen, setMobileOpen] = useState(false);
    const location = useLocation();
    const { openMenu } = useCommands();

    useEffect(() => setMobileOpen(false), [location.pathname]);

    const links = [
        { to: '/', label: 'Home', end: true },
        { to: '/po-processor', label: 'PO Processor' },
        { to: '/data-formatter', label: 'Data Formatter' },
        ...(isAuthenticated
            ? [
                  { to: '/fcr-draft', label: 'FCR Draft' },
                  { to: '/projects', label: 'Projects' },
              ]
            : []),
    ];

    return (
        <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur-md supports-[backdrop-filter]:bg-bg/70">
            <div className="container-page flex h-16 items-center gap-6">
                <Logo />

                <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
                    {links.map((l) => (
                        <NavLink key={l.to} to={l.to} end={l.end} className={navClass}>
                            {l.label}
                        </NavLink>
                    ))}
                </nav>

                <div className="ml-auto flex items-center gap-2">
                    <button
                        type="button"
                        onClick={openMenu}
                        className="hidden h-8 w-56 items-center gap-2 rounded-md border border-border bg-bg-subtle px-2.5 text-[13px] text-fg-subtle transition-colors hover:border-border-strong hover:text-fg-muted lg:flex"
                        aria-label="Open command menu"
                    >
                        <Search className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="flex-1 text-left">Search…</span>
                        <kbd className="kbd">{MOD_KEY}</kbd>
                        <kbd className="kbd -ml-1">K</kbd>
                    </button>
                    <button
                        type="button"
                        onClick={openMenu}
                        className="btn btn-ghost btn-sm btn-icon lg:hidden"
                        aria-label="Open command menu"
                    >
                        <Search />
                    </button>
                    {isAuthenticated ? (
                        <UserMenu user={user} signOut={signOut} />
                    ) : (
                        <>
                            <div className="hidden sm:block">
                                <ThemeSwitcher />
                            </div>
                            <Link to="/login" className="btn btn-ghost btn-sm">
                                Log in
                            </Link>
                            <Link to="/register" className="btn btn-primary btn-sm">
                                Sign up
                            </Link>
                        </>
                    )}
                    <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-icon md:hidden"
                        onClick={() => setMobileOpen((v) => !v)}
                        aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
                        aria-expanded={mobileOpen}
                    >
                        {mobileOpen ? <X /> : <Menu />}
                    </button>
                </div>
            </div>

            {mobileOpen && (
                <nav className="border-t border-border bg-bg md:hidden" aria-label="Mobile">
                    <div className="container-page flex flex-col py-2">
                        {links.map((l) => (
                            <NavLink
                                key={l.to}
                                to={l.to}
                                end={l.end}
                                className={({ isActive }) =>
                                    `rounded-md px-3 py-2.5 text-[15px] ${isActive ? 'bg-muted text-fg' : 'text-fg-muted'}`
                                }
                            >
                                {l.label}
                            </NavLink>
                        ))}
                    </div>
                </nav>
            )}
        </header>
    );
};

export default Header;
