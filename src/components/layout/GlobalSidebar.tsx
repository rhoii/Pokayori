'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Bookmark, BookOpen, Clapperboard, Compass, Film, Home, Layers, Settings, Sparkles, Tv, type LucideIcon } from 'lucide-react';
import { PokayoriLogo } from './PokayoriLogo';
import { formatPagePath, type FormatPage } from '@/lib/catalog/formatPages';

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

type SidebarProps = { pathname: string | null; onSettings: () => void; settingsOpen: boolean };

function Sidebar({ pathname, onSettings, settingsOpen, media }: SidebarProps & { media?: string | null }) {
  return (
    <aside className="global-rail hidden md:flex" aria-label="Pokayori sidebar">
      <Link href="/" className="global-rail-logo" aria-label="Pokayori Home">
        <PokayoriLogo showWordmark={false} />
      </Link>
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
      <button type="button" className="global-rail-item global-rail-settings" data-label="Settings"
        aria-label="Settings" aria-expanded={settingsOpen} onClick={onSettings}>
        <Settings size={19} strokeWidth={1.75} aria-hidden="true" />
      </button>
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
