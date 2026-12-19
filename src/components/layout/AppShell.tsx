'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUp, Bookmark, Compass, Home, Search, Settings } from 'lucide-react';
import { PokayoriLogo } from './PokayoriLogo';
import { ThemeSwitcher } from './ThemeSwitcher';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { QuickSearchModal } from './QuickSearchModal';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/explore', label: 'Explore', icon: Compass },
  { href: '/shelf', label: 'My Shelf', icon: Bookmark },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [headerHidden, setHeaderHidden] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  const footerRef = useRef<HTMLElement>(null);
  const lastScrollYRef = useRef(0);

  useEffect(() => {
    setPendingHref(null);
    setQuickSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!pendingHref) return;
    const safety = window.setTimeout(() => setPendingHref(null), 8000);
    return () => window.clearTimeout(safety);
  }, [pendingHref]);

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
    <div className="flex min-h-screen flex-col overflow-x-clip bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[160] focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink"
      >
        Skip to main content
      </a>

      {/* Editorial Midnight Bookshop Header (seamless, no harsh divider) */}
      <header
        data-global-navigation
        className={`sticky top-0 z-40 bg-bg/92 backdrop-blur-md transition-transform duration-300 ease-out ${
          headerHidden ? '-translate-y-full' : 'translate-y-0'
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
          <div className="flex items-center gap-7">
            <Link
              href="/"
              aria-label="Pokayori Home"
              className="shrink-0 rounded-lg transition-opacity hover:opacity-85"
            >
              <PokayoriLogo className="max-[380px]:gap-1.5 max-[380px]:[&>span]:text-base" />
            </Link>

            <nav
              aria-label="Main navigation"
              className="hidden h-16 items-stretch gap-1 md:flex"
            >
              {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
                const active = href === '/' ? pathname === '/' : pathname?.startsWith(href);
                const isHighlighted = pendingHref ? pendingHref === href : active;
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    onClick={() => {
                      if (href !== pathname) setPendingHref(href);
                    }}
                    className={`relative inline-flex items-center gap-2 whitespace-nowrap px-3.5 text-sm transition-colors duration-150 ${
                      isHighlighted
                        ? 'font-semibold text-ink'
                        : 'font-medium text-muted hover:text-ink'
                    }`}
                  >
                    <Icon
                      size={15}
                      strokeWidth={1.85}
                      className={isHighlighted ? 'text-accent' : 'text-muted'}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                    {isHighlighted && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 bottom-0 h-[2px] rounded-t-full bg-accent"
                      />
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {/* Unified Search Trigger -> QuickSearchModal */}
            <button
              type="button"
              onClick={() => setQuickSearchOpen(true)}
              aria-label="Search Pokayori"
              className="pk-touch-target inline-flex h-9 items-center gap-2 rounded-full bg-surface/80 px-3.5 text-xs text-muted transition-colors hover:bg-surface hover:text-ink sm:w-52 lg:w-60"
            >
              <Search size={14} strokeWidth={1.85} className="shrink-0 text-muted" aria-hidden="true" />
              <span className="hidden flex-1 truncate text-left sm:inline">Find a story...</span>
              <kbd className="hidden rounded bg-bg/80 px-1.5 py-0.5 text-xs text-muted sm:inline">
                /
              </kbd>
            </button>

            <ThemeSwitcher compact />

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              title="Settings"
              aria-expanded={settingsOpen}
              className={`pk-touch-target flex h-9 w-9 items-center justify-center rounded-full transition-colors duration-150 active:scale-95 ${
                settingsOpen
                  ? 'bg-elevated text-accent'
                  : 'bg-surface/80 text-muted hover:bg-surface hover:text-ink'
              }`}
            >
              <Settings size={15} strokeWidth={1.85} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-8 sm:px-8 md:pb-10 lg:px-10"
      >
        {children}
      </main>

      <footer ref={footerRef} className="mt-8 hidden bg-surface/35 md:block">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-8 py-7 text-xs text-muted lg:px-10">
          <div className="flex items-center gap-3">
            <PokayoriLogo showWordmark={false} />
            <span>
              <strong className="font-display text-sm font-semibold text-ink">Pokayori</strong> —
              Movies, Anime, Manga &amp; Manhwa under one warm roof.
            </span>
          </div>
          <div className="flex items-center gap-5">
            <Link href="/explore?media=movie" className="transition-colors duration-150 hover:text-ink">
              Movies
            </Link>
            <Link href="/explore?media=anime" className="transition-colors duration-150 hover:text-ink">
              Anime
            </Link>
            <Link href="/explore?media=manga" className="transition-colors duration-150 hover:text-ink">
              Manga
            </Link>
            <Link href="/explore?media=manhwa" className="transition-colors duration-150 hover:text-ink">
              Manhwa
            </Link>
            <Link href="/settings" className="transition-colors duration-150 hover:text-ink">
              Settings
            </Link>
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

      {/* Mobile Bottom Navigation (5 items, 44px+ targets, safe-area aware) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/96 px-2 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur-md md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          <Link
            href="/"
            aria-current={pathname === '/' ? 'page' : undefined}
            className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-xs font-medium transition-colors ${
              pathname === '/' ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            <Home size={16} strokeWidth={1.85} className={pathname === '/' ? 'text-accent' : ''} aria-hidden="true" />
            <span>Home</span>
          </Link>

          <Link
            href="/explore"
            aria-current={pathname?.startsWith('/explore') ? 'page' : undefined}
            className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-xs font-medium transition-colors ${
              pathname?.startsWith('/explore') ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            <Compass
              size={16}
              strokeWidth={1.85}
              className={pathname?.startsWith('/explore') ? 'text-accent' : ''}
              aria-hidden="true"
            />
            <span>Explore</span>
          </Link>

          <button
            type="button"
            onClick={() => setQuickSearchOpen(true)}
            aria-label="Search"
            className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            <Search size={16} strokeWidth={1.85} aria-hidden="true" />
            <span>Search</span>
          </button>

          <Link
            href="/shelf"
            aria-current={pathname?.startsWith('/shelf') ? 'page' : undefined}
            className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-xs font-medium transition-colors ${
              pathname?.startsWith('/shelf') ? 'text-ink' : 'text-muted hover:text-ink'
            }`}
          >
            <Bookmark
              size={16}
              strokeWidth={1.85}
              className={pathname?.startsWith('/shelf') ? 'text-accent' : ''}
              aria-hidden="true"
            />
            <span>Shelf</span>
          </Link>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Settings"
            className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-xs font-medium transition-colors ${
              settingsOpen ? 'text-accent' : 'text-muted hover:text-ink'
            }`}
          >
            <Settings size={16} strokeWidth={1.85} aria-hidden="true" />
            <span>Settings</span>
          </button>
        </div>
      </nav>

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <QuickSearchModal open={quickSearchOpen} onClose={() => setQuickSearchOpen(false)} />
    </div>
  );
}
