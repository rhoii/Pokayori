'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';

export type CozyTheme = 'midnight-lamp' | 'warm-sepia' | 'sunlit-paper';

export const THEME_STORAGE_KEY = 'pokayori_theme';

export const COZY_THEMES: { id: CozyTheme; label: string; description: string }[] = [
  { id: 'midnight-lamp', label: 'Midnight Lamp', description: 'Warm espresso dark mode' },
  { id: 'warm-sepia', label: 'Warm Sepia', description: 'Soft amber reading mode' },
  { id: 'sunlit-paper', label: 'Sunlit Paper', description: 'Gentle cream daytime mode' },
];

interface ThemeContextValue {
  theme: CozyTheme;
  setTheme: (theme: CozyTheme) => void;
  mounted: boolean;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

export function isValidTheme(value: unknown): value is CozyTheme {
  return value === 'midnight-lamp' || value === 'warm-sepia' || value === 'sunlit-paper';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<CozyTheme>('midnight-lamp');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (isValidTheme(stored)) {
        setThemeState(stored);
        document.documentElement.setAttribute('data-theme', stored);
      } else {
        document.documentElement.setAttribute('data-theme', 'midnight-lamp');
      }
    } catch {
      document.documentElement.setAttribute('data-theme', 'midnight-lamp');
    }
    setMounted(true);
  }, []);

  const setTheme = (nextTheme: CozyTheme) => {
    setThemeState(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Storage unavailable (e.g. private browsing quota)
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, mounted }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return ctx;
}
