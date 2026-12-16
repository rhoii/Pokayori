'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowUp, Home, Compass, Bookmark, Search, Star, X } from 'lucide-react';
import { PokayoriLogo } from './PokayoriLogo';
import { ThemeSwitcher } from './ThemeSwitcher';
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
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const searchRef=useRef<HTMLInputElement>(null);
  const mobileSearchRef=useRef<HTMLInputElement>(null);
  const searchBoxRef=useRef<HTMLFormElement>(null);

  useEffect(() => {
    setPendingHref(null);
    setSearchOpen(false);
    setMobileSearchOpen(false);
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
    setMobileSearchOpen(false);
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

      <header className="relative z-40 px-2 pt-3 sm:px-5 md:h-[72px]">
        <div className="pk-binding pk-header" data-docked={scrolled}>
          <Link
            href="/"
            aria-label="Pokayori Home"
            className="pk-brand shrink-0 justify-self-start rounded-lg"
          >
            <PokayoriLogo className="max-[380px]:gap-1 max-[380px]:[&>span]:text-base" />
          </Link>

          <nav
            aria-label="Main navigation"
            className="hidden items-center gap-0.5 md:flex lg:gap-1"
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
                  className={`inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-[13px] font-medium transition-colors lg:px-4 ${
                    isHighlighted
                      ? 'pk-current font-semibold'
                      : 'text-muted hover:bg-elevated hover:text-ink'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center justify-self-end gap-0 sm:gap-2 lg:gap-3">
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
                placeholder="Search stories"
                aria-label="Quick search Pokayori"
                className="pk-search w-32 appearance-none rounded-full bg-bg py-2 pl-9 pr-2 text-xs text-ink placeholder:text-muted ring-1 ring-border transition-shadow focus:outline-none focus:ring-accent lg:w-44"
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
              className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition-all duration-150 hover:text-accent active:scale-95 sm:hidden"
            >
              {mobileSearchOpen ? <X className="h-3.5 w-3.5" aria-hidden="true" /> : <Search className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>

            <ThemeSwitcher compact />
            {scrolled && (
              <button
                type="button"
                aria-label="Back to top"
                title="Back to top"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="hidden h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-elevated hover:text-accent md:flex"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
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
              <div className="mt-2 max-h-64 overflow-y-auto divide-y divide-border/50">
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
                          <SafeCoverImage src={item.coverImage} alt={item.title} mediaType={item.mediaType} className="h-full w-full" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display font-semibold text-ink">{item.title}</p>
                          <p className="text-[11px] capitalize text-muted">
                            {item.mediaType}{item.year ? ` · ${item.year}` : ''}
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
        className="mx-auto w-full max-w-[1400px] flex-1 px-5 pb-24 pt-8 sm:px-8 md:pb-28 lg:px-10"
      >
        {children}
      </main>

      <footer className="hidden bg-bg pb-20 md:block">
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

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="pk-binding fixed inset-x-3 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 mx-auto max-w-sm md:hidden"
      >
        <div className="grid grid-cols-3 gap-1 p-1.5">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname?.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-full text-xs max-[360px]:gap-1 max-[360px]:text-[11px] font-medium transition-all duration-150 active:scale-95 ${
                  active ? 'pk-current' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="h-[18px] w-[18px] transition-transform duration-150" aria-hidden="true" />
                <span>{label}</span>

              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
