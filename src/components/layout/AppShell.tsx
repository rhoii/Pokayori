'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUp, ArrowUpRight, Bookmark, BookOpen, Compass, Home, Moon, Search, Settings, Sun } from 'lucide-react';
import { PokayoriLogo } from './PokayoriLogo';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { QuickSearchModal } from './QuickSearchModal';
import { GlobalSidebar } from './GlobalSidebar';
import { COZY_THEMES, useTheme, type CozyTheme } from './ThemeProvider';

const MOBILE_THEME_ICONS: Record<CozyTheme, typeof Moon> = {
  'midnight-lamp': Moon,
  'warm-sepia': BookOpen,
  'sunlit-paper': Sun,
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, setTheme } = useTheme();
  const [headerHidden, setHeaderHidden] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);

  const footerRef = useRef<HTMLElement>(null);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    setQuickSearchOpen(false);
  }, [pathname]);

  // Global keyboard shortcuts (/, Ctrl+K, Cmd+K) & gentle scroll hide/reveal
  useEffect(() => {
    function key(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSettingsOpen(false);
        setQuickSearchOpen((v) => !v);
        return;
      }

      if (
        event.key === '/' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isEditable &&
        !settingsOpen
      ) {
        event.preventDefault();
        setQuickSearchOpen(true);
      }
    }

    function onScroll() {
      const y = window.scrollY;
      setShowBackToTop(y > 600);

      const reduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (reduced || settingsOpen || quickSearchOpen || y < 96) {
        setHeaderHidden(false);
        lastScrollYRef.current = y;
        return;
      }

      const delta = y - lastScrollYRef.current;
      if (delta > 12) {
        setHeaderHidden(true);
      } else if (delta < -8) {
        setHeaderHidden(false);
      }
      lastScrollYRef.current = y;
    }

    lastScrollYRef.current = window.scrollY;
    onScroll();
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('scroll', onScroll);
    };
  }, [settingsOpen, quickSearchOpen]);

  useEffect(() => {
    const el = footerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        setFooterVisible(entries.some((entry) => entry.isIntersecting));
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="app-shell flex min-h-screen flex-col overflow-x-clip bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[160] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink"
      >
        Skip to main content
      </a>

      <button type="button" className="reader-rail-edge" aria-label="Show navigation"
        onMouseDown={event => event.preventDefault()} />
      <GlobalSidebar pathname={pathname} onSettings={() => setSettingsOpen(true)} settingsOpen={settingsOpen}
        onSearch={() => setQuickSearchOpen(true)} />

      {/* Mobile-only header (md:hidden — desktop uses GlobalSidebar) */}
      <header
        data-global-navigation
        className={`mobile-site-header sticky top-0 z-40 transition-transform duration-300 ease-out md:hidden ${
          headerHidden ? '-translate-y-full' : 'translate-y-0'
        }`}
      >
        <div className="mx-auto flex h-[54px] max-w-7xl items-center justify-between gap-3 px-5">
          <Link
            href="/"
            aria-label="Pokayori Home"
            className="shrink-0 rounded-lg transition-opacity hover:opacity-85"
          >
            <PokayoriLogo className="gap-2.5 [&>span]:text-[1.15rem] [&>span]:tracking-[-0.015em]" />
          </Link>

          <div className="flex items-center gap-2">
            {(() => {
              const currentIdx = COZY_THEMES.findIndex((t) => t.id === theme);
              const nextTheme = COZY_THEMES[(currentIdx + 1) % COZY_THEMES.length];
              const currentLabel = COZY_THEMES[currentIdx]?.label ?? 'Midnight Lamp';
              const ThemeIcon = MOBILE_THEME_ICONS[theme] ?? Moon;
              return (
                <button
                  type="button"
                  onClick={() => setTheme(nextTheme.id)}
                  aria-label={`Switch theme from ${currentLabel} to ${nextTheme.label}`}
                  title={`Theme: ${currentLabel}`}
                  className="mobile-header-btn"
                >
                  <ThemeIcon size={17} strokeWidth={1.9} aria-hidden="true" />
                </button>
              );
            })()}

            <button
              type="button"
              onClick={() => setQuickSearchOpen(true)}
              aria-label="Search Pokayori"
              className="mobile-header-btn"
            >
              <Search size={17} strokeWidth={1.9} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className={`mx-auto w-full max-w-[var(--container-max)] flex-1 px-[var(--page-gutter)] pb-6 md:pb-12 ${pathname === '/explore' || pathname?.startsWith('/explore/') || pathname === '/shelf' ? 'pt-4 sm:pt-5 md:pt-7' : 'pt-8 md:pt-7'}`}
      >
        {children}
      </main>

      <footer
        ref={footerRef}
        className="mobile-site-footer mt-12 border-t border-border-subtle bg-surface/25"
      >
        <div className="mx-auto flex max-w-[var(--container-max)] flex-col gap-5 px-[var(--page-gutter)] py-7 text-xs text-muted md:flex-row md:items-center md:justify-between md:gap-6 md:py-7">
          <div className="flex items-center gap-3">
            <PokayoriLogo showWordmark={false} />
            <div className="min-w-0">
              <p className="font-display text-[15px] font-semibold leading-tight tracking-tight text-ink">
                Pokayori
              </p>
              <p className="mt-0.5 text-xs leading-snug text-muted">
                Movies, TV, Anime, Manga &amp; Manhwa
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-3.5 md:flex-row md:items-center md:gap-6">
            <nav aria-label="Browse formats" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] text-ink/80 md:gap-x-5 md:text-xs">
              <Link href="/explore?media=movie" className="transition-colors duration-150 hover:text-accent">
                Movies
              </Link>
              <Link href="/explore?media=tv" className="transition-colors duration-150 hover:text-accent">
                TV
              </Link>
              <Link href="/explore?media=anime" className="transition-colors duration-150 hover:text-accent">
                Anime
              </Link>
              <Link href="/explore?media=manga" className="transition-colors duration-150 hover:text-accent">
                Manga
              </Link>
              <Link href="/explore?media=manhwa" className="transition-colors duration-150 hover:text-accent">
                Manhwa
              </Link>
            </nav>

            <span aria-hidden="true" className="hidden h-3.5 w-px bg-border-subtle md:block" />

            <div className="flex items-center justify-between gap-5 border-t border-border-subtle/60 pt-3 text-xs text-muted md:justify-start md:border-t-0 md:pt-0">
              <Link href="/settings" className="transition-colors duration-150 hover:text-ink">
                Settings
              </Link>
              <a
                href="https://github.com/rhoii/Pokayori"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 transition-colors duration-150 hover:text-ink"
              >
                <span>GitHub</span>
                <ArrowUpRight size={13} aria-hidden="true" className="text-muted/80" />
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* Lightweight Back-to-Top button on desktop when scrolled far */}
      {showBackToTop && !footerVisible && (
        <button
          type="button"
          aria-label="Back to top"
          title="Back to top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="animate-pk-pop fixed bottom-6 right-6 z-30 hidden h-10 w-10 items-center justify-center rounded-full border border-border bg-elevated text-accent shadow-[var(--shadow-lg)] transition-colors hover:border-accent md:flex"
        >
          <ArrowUp size={16} strokeWidth={1.85} aria-hidden="true" />
        </button>
      )}

      {/* Mobile Bottom Navigation (Midnight Bookshop walnut ledge + bookmark indicator) */}
      <nav
        aria-label="Mobile navigation"
        className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-40 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1 md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 items-center gap-0.5">
          <Link
            href="/"
            aria-current={pathname === '/' ? 'page' : undefined}
            className="mobile-nav-item"
          >
            <Home size={19} strokeWidth={1.85} aria-hidden="true" />
            <span>Home</span>
          </Link>

          <Link
            href="/explore"
            aria-current={pathname?.startsWith('/explore') ? 'page' : undefined}
            className="mobile-nav-item"
          >
            <Compass size={19} strokeWidth={1.85} aria-hidden="true" />
            <span>Explore</span>
          </Link>

          <button
            type="button"
            onClick={() => setQuickSearchOpen(true)}
            aria-label="Search"
            className="mobile-nav-item mobile-nav-search"
          >
            <span className="mobile-nav-search-ring" aria-hidden="true">
              <Search size={18} strokeWidth={2} />
            </span>
            <span>Search</span>
          </button>

          <Link
            href="/shelf"
            aria-current={pathname?.startsWith('/shelf') ? 'page' : undefined}
            className="mobile-nav-item"
          >
            <Bookmark size={19} strokeWidth={1.85} aria-hidden="true" />
            <span>Shelf</span>
          </Link>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            aria-expanded={settingsOpen}
            className="mobile-nav-item"
          >
            <Settings size={19} strokeWidth={1.85} aria-hidden="true" />
            <span>Settings</span>
          </button>
        </div>
      </nav>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <QuickSearchModal open={quickSearchOpen} onClose={() => setQuickSearchOpen(false)} />
    </div>
  );
}
