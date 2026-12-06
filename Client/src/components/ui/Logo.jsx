// src/components/ui/Logo.jsx - FCRDEMCO wordmark
import React from 'react';
import { Link } from 'react-router';

export const LogoMark = ({ className = 'w-6 h-6' }) => (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
        <rect width="32" height="32" rx="7" fill="currentColor" />
        <path d="M10 9h12v3H13.5v3H20v3h-6.5v5H10z" className="fill-bg" />
    </svg>
);

const Logo = ({ to = '/', className = '' }) => (
    <Link to={to} className={`inline-flex items-center gap-2 text-fg ${className}`} aria-label="FCRDEMCO home">
        <LogoMark />
        <span className="text-[15px] font-semibold tracking-[-0.03em]">FCRDEMCO</span>
    </Link>
);

export default Logo;
