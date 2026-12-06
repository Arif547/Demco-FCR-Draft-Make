// src/components/ui/ThemeSwitcher.jsx - System / Light / Dark segmented control
import React from 'react';
import { Monitor, Sun, Moon } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

const OPTIONS = [
    { value: 'system', label: 'System theme', Icon: Monitor },
    { value: 'light', label: 'Light theme', Icon: Sun },
    { value: 'dark', label: 'Dark theme', Icon: Moon },
];

const ThemeSwitcher = () => {
    const { theme, setTheme } = useTheme();

    return (
        <div className="inline-flex items-center gap-0.5 rounded-full border border-border p-0.5" role="group" aria-label="Theme">
            {OPTIONS.map(({ value, label, Icon }) => (
                <button
                    key={value}
                    type="button"
                    onClick={() => setTheme(value)}
                    aria-pressed={theme === value}
                    aria-label={label}
                    title={label}
                    className={`flex h-7 w-7 items-center justify-center rounded-full transition-colors ${
                        theme === value ? 'bg-muted text-fg' : 'text-fg-subtle hover:text-fg'
                    }`}
                >
                    <Icon className="h-3.5 w-3.5" />
                </button>
            ))}
        </div>
    );
};

export default ThemeSwitcher;
