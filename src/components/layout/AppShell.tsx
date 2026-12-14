'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Home, Compass, Bookmark, Play, Search } from 'lucide-react';
import { PokayoriLogo } from './PokayoriLogo';
import { ThemeSwitcher } from './ThemeSwitcher';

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
  const searchRef=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    function key(event:KeyboardEvent){if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&searchRef.current?.getClientRects().length){event.preventDefault();searchRef.current.focus();}}
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[]);

  const handleHeaderSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = navSearch.trim();
    router.push(q ? `/explore?q=${encodeURIComponent(q)}` : '/explore');
  };

  return (
    <div className="flex min-h-screen flex-col bg-bg text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[#110f0d]"
      >
        Skip to main content
      </a>

      {/* Slim editorial header */}
      <header className="sticky top-0 z-40 border-b border-border/40 bg-bg/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              aria-label="Pokayori Home"
              className="rounded-lg transition-opacity hover:opacity-85"
            >
              <PokayoriLogo />
            </Link>

            <nav aria-label="Main navigation" className="hidden items-center gap-1.5 md:flex">
              {NAV_ITEMS.map(({ href, label }) => {
                const active = href === '/' ? pathname === '/' : pathname?.startsWith(href);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active ? 'page' : undefined}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 ${
                      active
                        ? 'bg-surface text-accent'
                        : 'text-muted hover:bg-surface/60 hover:text-ink'
                    }`}
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <form onSubmit={handleHeaderSearch} className="relative hidden sm:block">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                ref={searchRef}
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Search all titles..."
                aria-label="Quick search Pokayori"
                className="w-52 appearance-none rounded-full border border-border/70 bg-surface py-1.5 pl-9 pr-3.5 text-xs text-ink placeholder:text-muted transition-all focus:w-72 focus:border-accent focus:outline-none"
                style={{ backgroundColor: 'var(--surface)', color: 'var(--text-primary)' }}
              />
            </form>

            <ThemeSwitcher compact />
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-24 pt-5 sm:px-6 md:pb-16 lg:px-8"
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
            <Link href="/explore?media=movie" className="hover:text-ink">
              Movies
            </Link>
            <Link href="/explore?media=anime" className="hover:text-ink">
              Anime
            </Link>
            <Link href="/explore?media=manga" className="hover:text-ink">
              Manga
            </Link>
            <Link href="/explore?media=manhwa" className="hover:text-ink">
              Manhwa
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-border/70 bg-bg/95 backdrop-blur-xl md:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-4 px-2 py-2">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname?.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium transition-colors ${
                  active ? 'text-accent' : 'text-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
