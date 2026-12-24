'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Bookmark, BookOpen, Clapperboard, Compass, Film, Home, Layers, Moon, Palette, Search, Settings, Sparkles, Sun, Tv, type LucideIcon } from 'lucide-react';
import { PokayoriLogo } from './PokayoriLogo';
import { formatPagePath, type FormatPage } from '@/lib/catalog/formatPages';
import { COZY_THEMES, useTheme, type CozyTheme } from './ThemeProvider';

const navigation: { href: string; label: string; icon: LucideIcon }[] = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/explore', label: 'Explore', icon: Compass },
  { href: '/shelf', label: 'My Shelf', icon: Bookmark },
];

const formats: { id: FormatPage; label: string; icon: LucideIcon }[] = [
  { id: 'movie', label: 'Movies', icon: Film },
  { id: 'tv', label: 'TV', icon: Tv },
  { id: 'anime', label: 'Anime', icon: Clapperboard },
  { id: 'donghua', label: 'Donghua', icon: Sparkles },
  { id: 'manga', label: 'Manga', icon: BookOpen },
  { id: 'manhwa', label: 'Manhwa', icon: Layers },
];

type SidebarProps = { pathname: string | null; onSettings: () => void; settingsOpen: boolean; onSearch: () => void };

const themeIcons: Record<CozyTheme, LucideIcon> = {
  'midnight-lamp': Moon, 'warm-sepia': BookOpen, 'sunlit-paper': Sun,
};

function SidebarThemeSelector() {
  const { theme, setTheme } = useTheme();
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const close = (restoreFocus = false) => {
    setPosition(null);
    if (restoreFocus) trigger.current?.focus();
  };
  useEffect(() => {
    if (!position) return;
    menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node) && !trigger.current?.contains(event.target as Node)) setPosition(null);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setPosition(null);
        trigger.current?.focus();
      } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const buttons = Array.from(menu.current?.querySelectorAll('button') ?? []);
        const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
        if (buttons.length) {
          event.preventDefault();
          buttons[(index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length]?.focus();
        }
      } else if (event.key === 'Tab') setPosition(null);
    };
    const resize = () => setPosition(null);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', key);
    window.addEventListener('resize', resize);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', key);
      window.removeEventListener('resize', resize);
    };
  }, [position]);
  return (
    <>
      <button ref={trigger} type="button" className="global-rail-item" data-label="Theme"
        aria-label="Choose theme" aria-haspopup="menu" aria-expanded={Boolean(position)}
        onClick={() => {
          if (position) { close(); return; }
          const rect = trigger.current!.getBoundingClientRect();
          setPosition({ left: rect.right + 12, top: Math.max(8, Math.min(rect.top, window.innerHeight - 160)) });
        }}>
        <Palette size={19} strokeWidth={1.75} aria-hidden="true" />
      </button>
      {position && createPortal(
        <div ref={menu} role="menu" aria-label="Choose theme" className="global-rail-theme-menu"
          style={{ position: 'fixed', ...position }}>
          {COZY_THEMES.map(item => {
            const Icon = themeIcons[item.id];
            return <button key={item.id} type="button" role="menuitemradio" aria-checked={theme === item.id}
              onClick={() => { setTheme(item.id); close(true); }}>
              <Icon size={16} aria-hidden="true" />{item.label}
            </button>;
          })}
        </div>, document.body
      )}
    </>
  );
}

function Sidebar({ pathname, onSettings, settingsOpen, onSearch, media }: SidebarProps & { media?: string | null }) {
  return (
    <aside className="global-rail hidden md:flex" aria-label="Pokayori sidebar">
      <Link href="/" className="global-rail-logo" data-label="Pokayori Home" aria-label="Pokayori Home">
        <PokayoriLogo showWordmark={false} />
      </Link>
      <button type="button" className="global-rail-item global-rail-search" data-label="Search"
        aria-label="Search Pokayori" onClick={onSearch}>
        <Search size={19} strokeWidth={1.75} aria-hidden="true" />
      </button>
      <nav aria-label="Main navigation" className="global-rail-nav">
        <div className="global-rail-group">
          {navigation.map(({ href, label, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname === href && (href !== '/explore' || !media || media === 'all');
            return (
              <Link key={href} href={href} className="global-rail-item" data-label={label}
                aria-label={label} aria-current={active ? 'page' : undefined}>
                <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
              </Link>
            );
          })}
        </div>
        <div className="global-rail-group" aria-label="Content formats">
          {formats.map(({ id, label, icon: Icon }) => (
            <Link key={id} href={formatPagePath(id)} className="global-rail-item" data-label={label}
              aria-label={label} aria-current={pathname === formatPagePath(id) || (pathname === '/explore' && media === id) ? 'page' : undefined}>
              <Icon size={19} strokeWidth={1.75} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </nav>
      <div className="global-rail-actions">
        <SidebarThemeSelector />
        <button type="button" className="global-rail-item" data-label="Settings"
          aria-label="Settings" aria-expanded={settingsOpen} onClick={onSettings}>
          <Settings size={19} strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

function SidebarWithSearch(props: SidebarProps) {
  const search = useSearchParams();
  return <Sidebar {...props} media={search.get('media')} />;
}

export function GlobalSidebar(props: SidebarProps) {
  return <Suspense fallback={<Sidebar {...props} />}><SidebarWithSearch {...props} /></Suspense>;
}
