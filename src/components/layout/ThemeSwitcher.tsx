'use client';

import React from 'react';
import { Moon, BookOpen, Sun } from 'lucide-react';
import { COZY_THEMES, type CozyTheme, useTheme } from './ThemeProvider';

const THEME_ICONS: Record<CozyTheme, React.ReactNode> = {
  'midnight-lamp': <Moon className="h-4 w-4" aria-hidden="true" />,
  'warm-sepia': <BookOpen className="h-4 w-4" aria-hidden="true" />,
  'sunlit-paper': <Sun className="h-4 w-4" aria-hidden="true" />,
};

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme, mounted } = useTheme();

  return (
    <div
      role="group"
      aria-label="Choose cozy theme"
      className="inline-flex items-center rounded-full bg-bg p-0.5 shadow-inner"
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
            className={`inline-flex items-center justify-center gap-1 rounded-full min-h-8 min-w-8 max-[360px]:min-w-7 px-1.5 text-[11px] font-medium transition-all duration-150 active:scale-95 ${
              active
                ? 'bg-elevated text-accent shadow-sm'
                : 'text-muted hover:bg-bg hover:text-ink'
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
