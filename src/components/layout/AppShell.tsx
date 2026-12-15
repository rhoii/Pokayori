'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowUp, Home, Compass, Bookmark, Play, Search, Star } from 'lucide-react';
import { PokayoriLogo } from './PokayoriLogo';
import { ThemeSwitcher } from './ThemeSwitcher';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import type { StoryItem } from '@/types/story';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/explore', label: 'Explore', icon: Compass },
  { href: '/watch', label: 'Watch', icon: Play },
  { href: '/shelf', label: 'My Shelf', icon: Bookmark },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [navSearch, setNavSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchResults, setSearchResults] = useState<StoryItem[]>([]);
  const [scrolled, setScrolled] = useState(false);
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const searchRef=useRef<HTMLInputElement>(null);
  const searchBoxRef=useRef<HTMLFormElement>(null);

  useEffect(() => {
    setPendingHref(null);
    setSearchOpen(false);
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

  useEffect(()=>{
    function key(event:KeyboardEvent){if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&searchRef.current?.getClientRects().length){event.preventDefault();searchRef.current.focus();}}
    function onScroll(){setScrolled(window.scrollY > 100);}
    onScroll();
    window.addEventListener('keydown',key);
    window.addEventListener('scroll',onScroll,{passive:true});
    return()=>{
      window.removeEventListener('keydown',key);
      window.removeEventListener('scroll',onScroll);
    };
  },[]);

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = navSearch.trim();
    setSearchOpen(false);
    setPendingHref('/explore');
    router.push(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore');
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#110f0d]"
      >
        Skip to main content
      </a>

      {/* Top floating pill header (scrolls away cleanly so it never covers the player) */}
      <header className="relative z-40 px-4 pt-3 sm:px-6 lg:px-8">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 rounded-full border border-border bg-surface px-4 shadow-cozy ring-1 ring-white/5">
          <Link
            href="/"
            aria-label="Pokayori Home"
            className="shrink-0 rounded-lg pl-1 transition-opacity hover:opacity-85"
          >
            <PokayoriLogo />
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-1 md:flex"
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
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-150 active:scale-95 ${
                    isHighlighted
                      ? 'bg-accent text-[#110f0d] font-semibold shadow-sm'
                      : 'text-muted hover:bg-elevated/70 hover:text-ink'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <form ref={searchBoxRef} onSubmit={handleHeaderSearch} className="relative hidden sm:block">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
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
                placeholder="Search..."
                aria-label="Quick search Pokayori"
                className="w-44 appearance-none rounded-full bg-bg py-1.5 pl-9 pr-3.5 text-xs text-ink placeholder:text-muted ring-1 ring-white/10 transition-all duration-200 focus:w-64 focus:outline-none focus:ring-accent"
                style={{ backgroundColor: 'var(--bg)', color: 'var(--text-primary)' }}
              />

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

            <ThemeSwitcher compact />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        key={pathname}
        className="animate-pk-page mx-auto w-full max-w-[1400px] flex-1 px-5 pb-24 pt-8 sm:px-8 md:pb-20 lg:px-10"
      >
        {children}
      </main>

      <footer className="hidden border-t border-border/40 bg-bg md:block">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between gap-4 px-8 py-7 text-xs text-muted">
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
          </div>
        </div>
      </footer>

      {/* Solid floating bottom dock when scrolled down on desktop */}
      <div
        aria-hidden={!scrolled}
        className={`fixed bottom-5 left-1/2 z-40 hidden -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-2 shadow-[0_14px_40px_rgba(0,0,0,0.65)] ring-1 ring-white/5 transition-all duration-300 md:flex ${
          scrolled
            ? 'pointer-events-auto translate-y-0 opacity-100'
            : 'pointer-events-none translate-y-6 opacity-0'
        }`}
      >
        <Link
          href="/"
          aria-label="Pokayori Home"
          tabIndex={scrolled ? 0 : -1}
          className="rounded-full p-1 transition-opacity hover:opacity-85"
        >
          <PokayoriLogo showWordmark={false} />
        </Link>

        <nav aria-label="Bottom dock navigation" className="flex items-center gap-1">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname?.startsWith(href);
            const isHighlighted = pendingHref ? pendingHref === href : active;
            return (
              <Link
                key={href}
                href={href}
                tabIndex={scrolled ? 0 : -1}
                onClick={() => {
                  if (href !== pathname) setPendingHref(href);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all duration-150 active:scale-95 ${
                  isHighlighted
                    ? 'bg-accent font-semibold text-[#110f0d] shadow-sm'
                    : 'text-muted hover:bg-elevated/70 hover:text-ink'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="mx-0.5 h-4 w-px bg-border/60" aria-hidden="true" />

        <ThemeSwitcher compact />

        <button
          type="button"
          tabIndex={scrolled ? 0 : -1}
          aria-label="Back to top"
          title="Back to top"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-bg/70 text-muted transition-all duration-150 hover:-translate-y-0.5 hover:text-accent active:scale-90"
        >
          <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-surface md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 px-2 py-2">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname?.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1 text-[11px] font-medium transition-all duration-150 active:scale-95 ${
                  active ? 'text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 transition-transform duration-150" aria-hidden="true" />
                <span>{label}</span>
                {active && (
                  <span aria-hidden="true" className="mt-0.5 h-1 w-4 rounded-full bg-accent" />
                )}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
