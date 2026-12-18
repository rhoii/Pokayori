'use client';

import React from 'react';
import { Moon, BookOpen, Sun } from 'lucide-react';
import { COZY_THEMES, type CozyTheme, useTheme } from './ThemeProvider';

const THEME_ICONS: Record<CozyTheme, React.ReactNode> = {
  'midnight-lamp': <Moon size={15} strokeWidth={1.85} aria-hidden="true" />,
  'warm-sepia': <BookOpen size={15} strokeWidth={1.85} aria-hidden="true" />,
  'sunlit-paper': <Sun size={15} strokeWidth={1.85} aria-hidden="true" />,
};

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme, mounted } = useTheme();

  return (
    <div
      role="group"
      aria-label="Choose theme"
      className="inline-flex items-center rounded-full bg-surface/80 p-0.5 transition-colors"
    >
      {COZY_THEMES.map((item) => {
        const active = mounted ? theme === item.id : item.id === 'midnight-lamp';
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setTheme(item.id)}
            aria-label={`Switch to ${item.label} theme`}
            aria-pressed={active}
            title={item.label}
            className={`pk-touch-target inline-flex min-h-[34px] min-w-[34px] items-center justify-center gap-1.5 rounded-full px-2 text-xs font-medium transition-colors duration-150 active:scale-95 ${
              active
                ? 'bg-elevated text-accent shadow-[var(--shadow-sm)]'
                : 'text-muted hover:text-ink'
            }`}
          >
            {THEME_ICONS[item.id]}
            {!compact && <span className="hidden xl:inline">{item.label.split(' ')[0]}</span>}
          </button>
        );
      })}
    </div>
  );
}
