'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUp, Bookmark, BookOpen, ChevronLeft, ChevronRight, Compass, Home, Moon, Search, Settings, Sun } from 'lucide-react';
import { PokayoriLogo } from './PokayoriLogo';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { QuickSearchModal } from './QuickSearchModal';
import { GlobalSidebar } from './GlobalSidebar';
import { SiteAmbientBackdrop } from './SiteAmbientBackdrop';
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
  const [headerScrolled, setHeaderScrolled] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const isHome = pathname === '/';

  const footerRef = useRef<HTMLElement>(null);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    try {
      setSidebarCollapsed(localStorage.getItem('pokayori:sidebar-collapsed') === 'true');
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('pokayori:sidebar-collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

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
      setHeaderScrolled(y > 28);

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
    <div
      className="app-shell relative isolate flex min-h-screen flex-col overflow-x-clip text-ink"
      data-sidebar-collapsed={sidebarCollapsed ? 'true' : 'false'}
    >
      <SiteAmbientBackdrop />
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[160] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink"
      >
        Skip to main content
      </a>

      {/* Reading room keeps its original left-edge hover trigger untouched */}
      <button type="button" className="reader-rail-edge" aria-label="Show navigation"
        onMouseDown={event => event.preventDefault()} />
      {/* Normal desktop pages use an explicit click button to minimize / show the sidebar */}
      <button
        type="button"
        className="global-rail-toggle"
        aria-label={sidebarCollapsed ? 'Show navigation sidebar' : 'Minimize navigation sidebar'}
        aria-expanded={!sidebarCollapsed}
        title={sidebarCollapsed ? 'Show sidebar' : 'Minimize sidebar'}
        onClick={toggleSidebar}
      >
        {sidebarCollapsed ? (
          <ChevronRight size={14} strokeWidth={2.2} aria-hidden="true" />
        ) : (
          <ChevronLeft size={14} strokeWidth={2.2} aria-hidden="true" />
        )}
      </button>
      <GlobalSidebar pathname={pathname} onSettings={() => setSettingsOpen(true)} settingsOpen={settingsOpen}
        onSearch={() => setQuickSearchOpen(true)} />

      {/* Mobile-only header (md:hidden — desktop uses GlobalSidebar) */}
      <header
        data-global-navigation
        data-scrolled={headerScrolled ? 'true' : 'false'}
        className={`mobile-site-header sticky top-0 z-40 transition-transform duration-300 ease-out md:hidden ${
          headerHidden ? '-translate-y-full' : 'translate-y-0'
        }`}
      >
        <div className="mx-auto flex h-[50px] max-w-7xl items-center justify-between gap-3 px-4">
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
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className={`mx-auto w-full max-w-[var(--container-max)] flex-1 px-[var(--page-gutter)] pb-6 md:pb-12 ${
          isHome
            ? 'pt-0'
            : pathname === '/explore' || pathname?.startsWith('/explore/') || pathname === '/shelf'
              ? 'pt-4 sm:pt-5 md:pt-7'
              : 'pt-8 md:pt-7'
        }`}
      >
        {children}
      </main>

      <footer
        ref={footerRef}
        className="mobile-site-footer mt-12 border-t border-border-subtle bg-surface/25"
      >
        <div className="mx-auto flex max-w-[var(--container-max)] flex-col gap-4 px-[var(--page-gutter)] py-6 text-xs text-muted md:flex-row md:items-center md:justify-between md:gap-6 md:py-6">
          <div className="flex items-center justify-between gap-3 md:justify-start">
            <Link
              href="/"
              className="font-display text-base font-semibold tracking-tight text-ink transition-colors duration-150 hover:text-accent"
            >
              Pokayori
            </Link>

            {/* Mobile GitHub icon button (desktop renders on the right) */}
            <a
              href="https://github.com/rhoii/Pokayori"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Pokayori on GitHub"
              title="GitHub"
              className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-border-subtle bg-surface/70 text-muted transition-colors duration-150 hover:border-accent/45 hover:text-accent md:hidden"
            >
              <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
                <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
              </svg>
            </a>
          </div>

          <nav
            aria-label="Browse formats"
            className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-border-subtle/55 pt-3.5 text-[13px] text-muted md:border-t-0 md:pt-0 md:gap-x-5 md:text-xs"
          >
            <Link href="/explore/movie" className="transition-colors duration-150 hover:text-accent">
              Movies
            </Link>
            <Link href="/explore/tv" className="transition-colors duration-150 hover:text-accent">
              TV
            </Link>
            <Link href="/explore/anime" className="transition-colors duration-150 hover:text-accent">
              Anime
            </Link>
            <Link href="/explore/donghua" className="transition-colors duration-150 hover:text-accent">
              Donghua
            </Link>
            <Link href="/explore/manga" className="transition-colors duration-150 hover:text-accent">
              Manga
            </Link>
            <Link href="/explore/manhwa" className="transition-colors duration-150 hover:text-accent">
              Manhwa
            </Link>
          </nav>

          <a
            href="https://github.com/rhoii/Pokayori"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Pokayori on GitHub"
            title="GitHub"
            className="hidden h-9 w-9 items-center justify-center rounded-[10px] border border-border-subtle bg-surface/65 text-muted transition-colors duration-150 hover:border-accent/45 hover:text-accent md:inline-flex"
          >
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
            </svg>
          </a>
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
