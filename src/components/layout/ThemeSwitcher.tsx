'use client';

import React from 'react';
import { Moon, BookOpen, Sun } from 'lucide-react';
import { COZY_THEMES, type CozyTheme, useTheme } from './ThemeProvider';

const THEME_ICONS: Record<CozyTheme, React.ReactNode> = {
  'midnight-lamp': <Moon className="h-3.5 w-3.5" aria-hidden="true" />,
  'warm-sepia': <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />,
  'sunlit-paper': <Sun className="h-3.5 w-3.5" aria-hidden="true" />,
};

export function ThemeSwitcher({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme, mounted } = useTheme();

  return (
    <div
      role="group"
      aria-label="Choose cozy theme"
      className="inline-flex items-center gap-0.5 rounded-full border border-border/80 bg-surface/80 p-0.5 backdrop-blur-sm"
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
            className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition-all duration-150 active:scale-95 ${
              active
                ? 'bg-accent text-[#110f0d] shadow-sm'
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
