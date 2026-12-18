'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowUp, Home, Compass, Bookmark, Search, Settings, Star, X } from 'lucide-react';
import { PokayoriLogo } from './PokayoriLogo';
import { ThemeSwitcher } from './ThemeSwitcher';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { QuickSearchModal } from './QuickSearchModal';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import type { StoryItem } from '@/types/story';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/explore', label: 'Explore', icon: Compass },
  { href: '/shelf', label: 'My Shelf', icon: Bookmark },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [navSearch, setNavSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<StoryItem[]>([]);
  const [scrolled, setScrolled] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [footerVisible, setFooterVisible] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickSearchOpen, setQuickSearchOpen] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const mobileSearchRef = useRef<HTMLInputElement>(null);
  const searchBoxRef = useRef<HTMLFormElement>(null);
  const footerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    setPendingHref(null);
    setSearchOpen(false);
    setMobileSearchOpen(false);
    setQuickSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const q = navSearch.trim();
    if (q.length < 2) {
      setSearchResults([]);
      setSearchLoading(false);
      return;
    }
    const controller = new AbortController();
    setSearchLoading(true);
    const timer = setTimeout(() => {
      fetch(`/api/catalog?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((res) => (res.ok ? res.json() : { items: [] }))
        .then((data: { items?: StoryItem[] }) => {
          setSearchResults((data.items ?? []).slice(0, 6));
          setSearchLoading(false);
        })
        .catch((err) => {
          if (err instanceof Error && err.name === 'AbortError') return;
          setSearchLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [navSearch]);

  useEffect(() => {
    if (!searchOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (searchBoxRef.current?.contains(e.target as Node)) return;
      setSearchOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onEsc);
    };
  }, [searchOpen]);

  useEffect(() => {
    if (!pendingHref) return;
    const safety = setTimeout(() => setPendingHref(null), 8000);
    return () => clearTimeout(safety);
  }, [pendingHref]);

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
      setScrolled(y > 100);
      setShowBackToTop(y > 600);
    }
    onScroll();
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('keydown', key);
      window.removeEventListener('scroll', onScroll);
    };
  }, [settingsOpen]);

  // Hide desktop floating dock when the footer enters view so it never overlaps footer copy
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

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = navSearch.trim();
    setSearchOpen(false);
    setMobileSearchOpen(false);
    setPendingHref('/explore');
    router.push(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore');
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-ink"
      >
        Skip to main content
      </a>

      {/* Cozy Editorial Bookplate Header (warm solid surface, ribbon-bookmark active tab) */}
      <header className="relative z-40 px-4 pt-3.5 sm:px-6 lg:px-8">
        <div className="relative mx-auto flex h-[58px] max-w-6xl items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 shadow-cozy sm:px-5">
          {/* Subtle warm brass top hairline */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent"
          />

          <div className="flex items-center gap-4">
            <Link
              href="/"
              aria-label="Pokayori Home"
              className="shrink-0 rounded-lg transition-opacity hover:opacity-85"
            >
              <PokayoriLogo className="max-[380px]:gap-1.5 max-[380px]:[&>span]:text-base" />
            </Link>

            <span aria-hidden="true" className="hidden h-5 w-px bg-border md:block" />

            <nav
              aria-label="Main navigation"
              className="hidden h-[58px] items-stretch gap-1 md:flex"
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
                    className={`group relative inline-flex items-center gap-2 whitespace-nowrap px-3.5 text-xs transition-colors duration-150 active:scale-[0.97] ${
                      isHighlighted
                        ? 'font-semibold text-ink'
                        : 'font-medium text-muted hover:text-ink'
                    }`}
                  >
                    {/* Cozy bookmark ribbon tucked at the top edge */}
                    {isHighlighted && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-3 top-0 h-[3px] rounded-b-full bg-accent"
                      />
                    )}
                    <Icon
                      className={`h-3.5 w-3.5 transition-colors ${
                        isHighlighted ? 'text-accent' : 'text-muted group-hover:text-ink'
                      }`}
                      aria-hidden="true"
                    />
                    <span className={isHighlighted ? 'font-display text-[13px] tracking-tight' : ''}>
                      {label}
                    </span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <form ref={searchBoxRef} onSubmit={handleHeaderSearch} className="relative hidden sm:block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                ref={searchRef}
                value={navSearch}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setNavSearch(e.target.value);
                  setSearchOpen(true);
                }}
                placeholder="Find a story..."
                aria-label="Quick search Pokayori"
                className="w-44 appearance-none rounded-xl border border-border bg-bg py-1.5 pl-8 pr-8 text-xs text-ink placeholder:text-muted transition-all duration-200 focus:w-60 focus:border-accent focus:outline-none lg:w-48 lg:focus:w-64"
                style={{ backgroundColor: 'var(--bg)', color: 'var(--text-primary)' }}
              />
              {navSearch ? (
                <button
                  type="button"
                  onClick={() => {
                    setNavSearch('');
                    searchRef.current?.focus();
                  }}
                  aria-label="Clear header search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted hover:text-ink"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setQuickSearchOpen(true)}
                  aria-label="Open quick search modal"
                  title="Quick search (press / or Ctrl+K)"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded border border-border bg-surface px-1.5 py-0.5 text-[10px] font-medium text-muted transition-colors hover:border-accent hover:text-ink"
                >
                  /
                </button>
              )}

              {searchOpen && navSearch.trim().length >= 2 && (
                <div
                  role="listbox"
                  aria-label="Search suggestions"
                  className="animate-pk-dropdown absolute right-0 top-full z-50 mt-2.5 w-80 overflow-hidden rounded-2xl border border-border bg-surface shadow-[0_16px_44px_rgba(0,0,0,0.7)] ring-1 ring-white/5"
                >
                  {searchLoading && searchResults.length === 0 ? (
                    <div className="px-4 py-5 text-center text-xs text-muted">Searching...</div>
                  ) : searchResults.length > 0 ? (
                    <div className="divide-y divide-border/50">
                      <div className="max-h-80 overflow-y-auto p-1.5">
                        {searchResults.map((item) => (
                          <Link
                            key={item.id}
                            href={`/story/${item.id}`}
                            onClick={() => setSearchOpen(false)}
                            className="flex items-center gap-3 rounded-xl p-2 transition-colors hover:bg-elevated"
                          >
                            <div className="h-12 w-8 shrink-0 overflow-hidden rounded-md bg-bg">
                              <SafeCoverImage
                                src={item.coverImage}
                                alt={item.title}
                                mediaType={item.mediaType}
                                className="h-full w-full"
                              />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-display text-xs font-semibold text-ink">
                                {item.title}
                              </p>
                              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] capitalize text-muted">
                                <span>{item.mediaType}</span>
                                {item.year && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{item.year}</span>
                                  </>
                                )}
                                {item.rating !== null && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-0.5 text-accent">
                                      <Star className="h-2.5 w-2.5 fill-accent text-accent" aria-hidden="true" />
                                      {item.rating.toFixed(1)}
                                    </span>
                                  </>
                                )}
                              </p>
                            </div>
                          </Link>
                        ))}
                      </div>
                      <Link
                        href={`/explore?q=${encodeURIComponent(navSearch.trim())}`}
                        onClick={() => setSearchOpen(false)}
                        className="block px-4 py-2.5 text-center text-xs font-medium text-accent transition-colors hover:bg-elevated"
                      >
                        See all results for &ldquo;{navSearch.trim()}&rdquo; →
                      </Link>
                    </div>
                  ) : (
                    <div className="px-4 py-5 text-center text-xs text-muted">
                      No matches found for &ldquo;{navSearch.trim()}&rdquo;
                    </div>
                  )}
                </div>
              )}
            </form>

            <button
              type="button"
              aria-label={mobileSearchOpen ? 'Close search' : 'Open search'}
              aria-expanded={mobileSearchOpen}
              onClick={() => {
                setMobileSearchOpen((v) => {
                  const next = !v;
                  if (next) setTimeout(() => mobileSearchRef.current?.focus(), 20);
                  return next;
                });
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-bg text-muted transition-all duration-150 hover:text-accent active:scale-95 sm:hidden"
            >
              {mobileSearchOpen ? (
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Search className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <ThemeSwitcher compact />

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Settings"
              title="Settings"
              aria-expanded={settingsOpen}
              className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-all duration-150 active:scale-95 ${
                settingsOpen
                  ? 'border-accent bg-elevated text-accent'
                  : 'border-border bg-bg text-muted hover:border-accent/60 hover:text-ink'
              }`}
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Mobile expandable search bar + live suggestions */}
        {mobileSearchOpen && (
          <div className="animate-pk-dropdown mx-auto mt-2 max-w-6xl rounded-2xl border border-border bg-surface p-3 shadow-cozy sm:hidden">
            <form onSubmit={handleHeaderSearch} className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                ref={mobileSearchRef}
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Search movies, anime, manga..."
                aria-label="Mobile search Pokayori"
                className="w-full appearance-none rounded-xl border border-border bg-bg py-2 pl-9 pr-3.5 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </form>
            {navSearch.trim().length >= 2 && (
              <div className="mt-2 max-h-64 divide-y divide-border/50 overflow-y-auto">
                {searchLoading && searchResults.length === 0 ? (
                  <p className="py-3 text-center text-xs text-muted">Searching...</p>
                ) : searchResults.length > 0 ? (
                  <>
                    {searchResults.slice(0, 5).map((item) => (
                      <Link
                        key={item.id}
                        href={`/story/${item.id}`}
                        onClick={() => setMobileSearchOpen(false)}
                        className="flex items-center gap-3 py-2 text-xs"
                      >
                        <div className="h-10 w-7 shrink-0 overflow-hidden rounded bg-bg">
                          <SafeCoverImage
                            src={item.coverImage}
                            alt={item.title}
                            mediaType={item.mediaType}
                            className="h-full w-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display font-semibold text-ink">{item.title}</p>
                          <p className="text-[11px] capitalize text-muted">
                            {item.mediaType}
                            {item.year ? ` · ${item.year}` : ''}
                          </p>
                        </div>
                      </Link>
                    ))}
                    <Link
                      href={`/explore?q=${encodeURIComponent(navSearch.trim())}`}
                      onClick={() => setMobileSearchOpen(false)}
                      className="block pt-2.5 text-center text-xs font-medium text-accent"
                    >
                      See all results →
                    </Link>
                  </>
                ) : (
                  <p className="py-3 text-center text-xs text-muted">No matches found</p>
                )}
              </div>
            )}
          </div>
        )}
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1400px] flex-1 px-5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-8 sm:px-8 md:pb-6 lg:px-10"
      >
        {children}
      </main>

      <footer ref={footerRef} className="hidden bg-bg md:block">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-8 py-8 text-xs text-muted lg:px-10">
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
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="transition-colors duration-150 hover:text-ink"
            >
              Settings
            </button>
          </div>
        </div>
      </footer>

      {/* Cozy Editorial Floating Bottom Dock on scroll (hides cleanly when footer is visible) */}
      {(() => {
        const dockVisible = scrolled && !footerVisible;
        return (
      <div
        data-pokayori-dock="true"
        aria-hidden={!dockVisible}
        className={`fixed bottom-5 left-1/2 z-40 hidden -translate-x-1/2 items-center gap-2 rounded-2xl border border-border bg-surface px-3.5 py-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.65)] transition-all duration-300 md:flex ${
          dockVisible
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-6 opacity-0'
        }`}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-accent to-transparent opacity-60"
        />
        <Link
          href="/"
          aria-label="Pokayori Home"
          tabIndex={dockVisible ? 0 : -1}
          className="rounded-lg p-1 transition-opacity hover:opacity-85"
        >
          <PokayoriLogo showWordmark={false} />
        </Link>

        <span className="h-4 w-px bg-border" aria-hidden="true" />

        <nav aria-label="Bottom dock navigation" className="flex items-center gap-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname?.startsWith(href);
            const isHighlighted = pendingHref ? pendingHref === href : active;
            return (
              <Link
                key={href}
                href={href}
                tabIndex={dockVisible ? 0 : -1}
                onClick={() => {
                  if (href !== pathname) setPendingHref(href);
                }}
                className={`relative inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs transition-all duration-150 active:scale-95 ${
                  isHighlighted
                    ? 'bg-elevated font-semibold text-ink'
                    : 'font-medium text-muted hover:bg-elevated hover:text-ink'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 ${isHighlighted ? 'text-accent' : ''}`}
                  aria-hidden="true"
                />
                <span className={isHighlighted ? 'font-display text-[13px]' : ''}>{label}</span>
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

        <div className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />

        <button
          type="button"
          tabIndex={dockVisible ? 0 : -1}
          onClick={() => setQuickSearchOpen(true)}
          aria-label="Quick search"
          title="Quick search (/)"
          className="flex h-7 w-7 items-center justify-center rounded-xl border border-border bg-bg text-muted transition-all duration-150 hover:border-accent hover:text-accent active:scale-90"
        >
          <Search className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <ThemeSwitcher compact />

        <button
          type="button"
          tabIndex={dockVisible ? 0 : -1}
          onClick={() => setSettingsOpen(true)}
          aria-label="Settings"
          title="Settings"
          className={`flex h-7 w-7 items-center justify-center rounded-xl border transition-all duration-150 active:scale-90 ${
            settingsOpen
              ? 'border-accent bg-elevated text-accent'
              : 'border-border bg-bg text-muted hover:border-accent hover:text-accent'
          }`}
        >
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {showBackToTop && (
          <button
            type="button"
            tabIndex={dockVisible ? 0 : -1}
            aria-label="Back to top"
            title="Back to top"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="animate-pk-pop flex h-7 w-7 items-center justify-center rounded-xl border border-accent bg-bg text-accent transition-all duration-150 hover:-translate-y-0.5 active:scale-90"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>
        );
      })()}

      {/* Cozy Bookplate Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-40 mx-auto max-w-sm rounded-2xl border border-border bg-surface shadow-[0_12px_32px_rgba(0,0,0,0.6)] md:hidden"
      >
        <div className="grid grid-cols-3 gap-1 p-1.5">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname?.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition-all duration-150 active:scale-95 ${
                  active ? 'bg-elevated font-semibold text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-5 top-0 h-[2.5px] rounded-b-full bg-accent"
                  />
                )}
                <Icon className={`h-4 w-4 ${active ? 'text-accent' : ''}`} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <QuickSearchModal open={quickSearchOpen} onClose={() => setQuickSearchOpen(false)} />
    </div>
  );
}
