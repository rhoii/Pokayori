'use client';

import { ShelfLayoutLoading } from '@/components/ui/LayoutLoading';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Clapperboard, Download, Heart, Layers, MoreHorizontal, Search, Shuffle, Tv, Upload, X } from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { ContinueShelf } from './ContinueShelf';
import { useToast } from '@/components/ui/Toast';
import { getFavoriteIds, replaceFavoriteIds, toggleFavoriteStory } from '@/lib/store/personalization';
import { useShelf } from '@/lib/store/shelfStore';
import { PROGRESS_CHANGED } from '@/lib/media/progressEvents';
import { readContinueSignals, sortByContinueActivity } from '@/lib/media/homeContinue';
import { animeBookmarkSignals, animeRecoveryDismissed } from '@/lib/media/animeProgress';
import type { DisplayMediaCategory } from '@/lib/catalog/classification';
import type { ShelfEntry, StoryItem } from '@/types/story';
import { ShelfWall } from './ShelfBookcase';
import { SelectedBookDetails } from './SelectedBookDetails';
import { useShelfFormats } from './useShelfFormats';
import {
  groupShelfFormats, hasResumeProgress, matchesShelfCategory, shelfProgress, shelfResumeUrl, SHELF_FORMATS,
  type ShelfCategory, type ShelfFormat, type ShelfSort,
} from './shelfView';

const FORMAT_TAB_KEY = 'pokayori:shelf:format-tab';
const formatOrder: ShelfFormat[] = ['anime', 'movie', 'tv', 'donghua', 'manga', 'manhwa', 'unclassified'];
const formatIcons = { anime: Tv, movie: Clapperboard, tv: Tv, donghua: Clapperboard, manga: BookOpen, manhwa: Layers, unclassified: Layers };

const categories: { id: ShelfCategory; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'in_progress', label: 'In Progress' }, { id: 'saved', label: 'Saved' },
  { id: 'completed', label: 'Completed' },
];
const sorts = [
  { value: 'recent', label: 'Recently updated' }, { value: 'title', label: 'Title' },
  { value: 'progress', label: 'Progress' },
];
const EMPTY_TOTALS: Record<string, { totalUnits: number | null; finalTotal: boolean }> = {};
const EMPTY_FORMATS: Record<string, DisplayMediaCategory> = {};

export function ShelfClient({
  coverOverrides = {}, yearMap = {}, alternativeTitlesMap = {}, synopsisMap = {}, totals = EMPTY_TOTALS,
  formatOverrides = EMPTY_FORMATS,
}: {
  coverOverrides?: Record<string, string>;
  backdropOverrides?: Record<string, string>;
  yearMap?: Record<string, number>;
  alternativeTitlesMap?: Record<string, string[]>;
  synopsisMap?: Record<string, string>;
  totals?: Record<string, { totalUnits: number | null; finalTotal: boolean }>;
  formatOverrides?: Record<string, DisplayMediaCategory>;
}) {
  const { showToast } = useToast();
  const { entries, customLists, mounted, syncTotals, updateStatus, setProgress, upsertFromStory,
    setRating, removeEntry, removeFromContinue, importShelfJson } = useShelf();
  const [category, setCategory] = useState<ShelfCategory>('all');
  const [preferredFormat, setPreferredFormat] = useState<ShelfFormat | null>(null);
  const [searchFormat, setSearchFormat] = useState<ShelfFormat | null>(null);
  const [sort, setSort] = useState<ShelfSort>('recent');
  const [query, setQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [archived, setArchived] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [previewAnchor, setPreviewAnchor] = useState<HTMLButtonElement | null>(null);
  const [keyboardSelection, setKeyboardSelection] = useState(false);
  const [pick, setPick] = useState<ShelfEntry | null>(null);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [, setProgressRevision] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const optionsRef = useRef<HTMLDivElement>(null);
  const optionsButtonRef = useRef<HTMLButtonElement>(null);
  const optionsId = useId();

  useEffect(() => {
    try {
      const saved = localStorage.getItem(FORMAT_TAB_KEY) as ShelfFormat | null;
      if (saved && formatOrder.includes(saved)) setPreferredFormat(saved);
    } catch {}
  }, []);

  const selectFormat = (next: ShelfFormat) => {
    setPreferredFormat(next);
    try { localStorage.setItem(FORMAT_TAB_KEY, next); } catch {}
    if (query.trim()) setSearchFormat(next);
    setSelectedId(null);
  };

  useEffect(() => {
    if (!mounted) return;
    const nativeIds = new Set(animeBookmarkSignals(window.localStorage).map(item => item.id));
    const missing = readContinueSignals(window.localStorage).filter(signal => {
      if (entries.some(entry => entry.storyId === signal.id)) return false;
      if (signal.kind === 'read') return true;
      return (nativeIds.has(signal.id) || /(?:^|-)anime(?:-|$)/.test(signal.id)) &&
        !animeRecoveryDismissed(signal.id);
    });
    const controller = new AbortController();
    void Promise.all(missing.map(async signal => {
      try {
        const response = await fetch('/api/story/' + encodeURIComponent(signal.id), { signal: controller.signal });
        if (!response.ok) return null;
        const data = await response.json() as { story?: StoryItem };
        if (data.story?.id !== signal.id) return null;
        if (signal.kind === 'read') {
          return data.story.mediaType === 'manga' || data.story.mediaType === 'manhwa' ? data.story : null;
        }
        return data.story.mediaType === 'anime' ? data.story : null;
      } catch { return null; }
    })).then(stories => {
      if (controller.signal.aborted) return;
      for (const story of stories) {
        if (story && (story.mediaType !== 'anime' || !animeRecoveryDismissed(story.id))) {
          upsertFromStory(story, 'in_progress', { silent: true });
        }
      }
    });
    return () => controller.abort();
  }, [mounted, entries, upsertFromStory]);

  useEffect(() => {
    const refresh = () => setProgressRevision(value => value + 1);
    window.addEventListener(PROGRESS_CHANGED, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(PROGRESS_CHANGED, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  useEffect(() => {
    if (!mounted) return;
    syncTotals(totals);
    const refresh = () => setFavorites(getFavoriteIds());
    refresh();
    window.addEventListener('pokayori:favorites-changed', refresh);
    return () => window.removeEventListener('pokayori:favorites-changed', refresh);
  }, [mounted, syncTotals, totals]);
  useEffect(() => {
    if (!optionsOpen) return;
    const down = (event: MouseEvent) => {
      if (!optionsRef.current?.contains(event.target as Node)) setOptionsOpen(false);
    };
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOptionsOpen(false);
        optionsButtonRef.current?.focus();
      }
    };
    window.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', down); window.removeEventListener('keydown', key); };
  }, [optionsOpen]);

  const cover = (entry: ShelfEntry) => coverOverrides[entry.storyId] ?? entry.coverImage;
  const formats = useShelfFormats(entries, formatOverrides, mounted);
  const signals = mounted ? readContinueSignals(window.localStorage) : [];
  const visible = (() => {
    const q = query.trim().toLowerCase();
    const matching = entries.filter(entry => (archived || entry.status !== 'dropped') &&
      matchesShelfCategory(entry, category, mounted) && (!favoritesOnly || favorites.has(entry.storyId)) &&
      (!q || [entry.title, ...(alternativeTitlesMap[entry.storyId] ?? [])].some(t => t.toLowerCase().includes(q))));
    if (category === 'in_progress' && sort === 'recent') return sortByContinueActivity(matching, signals);
    return matching.sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) :
        sort === 'progress' ? (shelfProgress(b, mounted).percent ?? -1) - (shelfProgress(a, mounted).percent ?? -1) ||
          b.updatedAt.localeCompare(a.updatedAt) : b.updatedAt.localeCompare(a.updatedAt));
  })();
  const searching = Boolean(query.trim());
  const shelves = groupShelfFormats(visible, formats)
    .sort((a, b) => formatOrder.indexOf(a.id) - formatOrder.indexOf(b.id));
  const availableShelves = shelves;
  const selectedFormat = searching
    ? shelves.find(shelf => shelf.id === searchFormat)?.id ?? null
    : availableShelves.find(shelf => shelf.id === preferredFormat)?.id ?? availableShelves[0]?.id ?? null;
  const displayedShelves = searching && !selectedFormat ? availableShelves : availableShelves.filter(shelf => shelf.id === selectedFormat);
  const continuing = sortByContinueActivity(
    mounted ? entries.filter(entry => !entry.continueDismissed && hasResumeProgress(entry)) : [], signals);
  const continueEntries = selectedFormat
    ? continuing.filter(entry => (formats[entry.storyId] ?? entry.displayCategory ??
      (entry.mediaType === 'anime' ? 'unclassified' : entry.mediaType)) === selectedFormat)
    : continuing;
  const tabEntries = mounted ? entries.filter(entry => archived || entry.status !== 'dropped') : [];
  const tabCounts = { all: tabEntries.length, in_progress: tabEntries.filter(entry => hasResumeProgress(entry)).length };
  const selected = visible.find(e => e.storyId === selectedId);
  useEffect(() => {
    if (selectedId && !selected) setSelectedId(null);
  }, [selectedId, selected]);
  const toggleFavorite = (id: string) => { toggleFavoriteStory(id); setFavorites(getFavoriteIds()); };
  const resetFilters = () => { setCategory('all'); setQuery(''); setSearchFormat(null); setFavoritesOnly(false); };
  const exportShelf = () => {
    const blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(),
      entries, customLists, favorites: Array.from(favorites) })], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'pokayori-shelf-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click(); URL.revokeObjectURL(url); setOptionsOpen(false);
    showToast({ message: 'Shelf JSON exported.', tone: 'success' });
  };
  const importShelf = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const result = importShelfJson(text);
      if (!result.ok) throw new Error(result.error || 'Could not import shelf JSON.');
      const parsed = JSON.parse(text) as { favorites?: unknown };
      if (Array.isArray(parsed.favorites)) setFavorites(replaceFavoriteIds(parsed.favorites.filter((v): v is string => typeof v === 'string')));
      showToast({ message: `Imported ${result.count ?? 0} shelf entries.`, tone: 'success' });
    } catch (error) {
      showToast({ message: error instanceof Error ? error.message : 'Please choose a valid shelf backup.', tone: 'error' });
    }
    setOptionsOpen(false);
  };

  if (!mounted) return <ShelfLayoutLoading />;

  const headerActions = <div className="shelf-header-actions">
        {continuing.length > 0 && <button type="button" aria-label="Tonight's Pick"
          onClick={() => setPick(continuing[Math.floor(Math.random() * continuing.length)])}
          className="shelf-header-action pk-touch-target">
          <Shuffle size={16} aria-hidden="true" /> <span>Tonight’s Pick</span>
        </button>}
        <div ref={optionsRef} className="relative">
          <button ref={optionsButtonRef} type="button" aria-label="Shelf options" aria-expanded={optionsOpen}
            aria-controls={optionsOpen ? optionsId : undefined} onClick={() => setOptionsOpen(v => !v)}
            className="shelf-header-action pk-touch-target"><MoreHorizontal size={18} /></button>
          {optionsOpen && <div id={optionsId} className="shelf-options-panel">
            <button type="button" onClick={() => { setArchived(v => !v); setOptionsOpen(false); }} className="shelf-menu-item">{archived ? 'Hide archived' : 'Show archived'}</button>
            <button type="button" onClick={exportShelf} className="shelf-menu-item"><Download size={14} /> Export shelf JSON</button>
            <button type="button" onClick={() => fileRef.current?.click()} className="shelf-menu-item"><Upload size={14} /> Import shelf JSON</button>
          </div>}
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={importShelf} />
        </div>
      </div>;

  return <div className="my-shelf">
    <h1 className="sr-only">My Shelf</h1>
    {continuing.length === 0 && <header className="shelf-header">{headerActions}</header>}

    {pick && <section aria-label="Tonight's pick" className="flex flex-wrap items-center gap-3 rounded-xl bg-surface p-3">
      <span className="font-display text-lg text-ink">Tonight’s Pick · {pick.title}</span>
      <Link href={shelfResumeUrl(pick)} className="text-sm font-medium text-accent hover:underline">Open</Link>
      <button type="button" aria-label="Dismiss tonight's pick" onClick={() => setPick(null)} className="pk-touch-target ml-auto p-2 text-muted"><X size={16} /></button>
    </section>}

    {mounted && continuing.length > 0 && <ContinueShelf entries={continueEntries} cover={cover} formats={formats} headingActions={headerActions}
      emptyMessage={selectedFormat ? `No ${SHELF_FORMATS.find(format => format.id === selectedFormat)?.label ?? 'matching'} stories to continue.` : 'No stories to continue in this view.'}
      onComplete={id => updateStatus(id, 'completed')} onRemoveContinue={removeFromContinue} onRemoveShelf={removeEntry} />}

    <section aria-label="Personal bookshelf" className="shelf-browser">
      <div className="shelf-toolbar">
        <div role="group" aria-label="Shelf status" className="shelf-categories"
          onKeyDown={event => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
            const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
            if (index < 0) return;
            event.preventDefault();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
              (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
            buttons[next].focus();
          }}>
          {categories.map(c => {
            const count = c.id === 'all' || c.id === 'in_progress' ? tabCounts[c.id] : undefined;
            const countId = optionsId + '-' + c.id + '-count';
            return <button key={c.id} type="button" aria-label={c.label}
              aria-describedby={mounted && count !== undefined ? countId : undefined}
              aria-pressed={category === c.id} onClick={() => setCategory(c.id)}
              className={category === c.id ? 'is-active' : ''}>
              {c.label}{mounted && count !== undefined && <span id={countId} className="shelf-tab-count"> ({count})</span>}
            </button>;
          })}
        </div>
        <div className="shelf-tools">
          <div className="shelf-search">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" aria-label="Search your shelf" placeholder="Search shelf" value={query}
              onChange={e => { setQuery(e.target.value); setSearchFormat(null); }} className="shelf-search-input" />
            {query && <button type="button" aria-label="Clear shelf search" onClick={() => { setQuery(''); setSearchFormat(null); }} className="shelf-clear-search"><X size={14} /></button>}
          </div>
          <Select aria-label="Sort shelf" size="sm" variant="ghost" className="shelf-tool-select" value={sort} options={sorts} onValueChange={v => setSort(v as ShelfSort)} />
          <button type="button" aria-label="Filter favorites" aria-pressed={favoritesOnly} onClick={() => setFavoritesOnly(v => !v)}
            title="Filter favorites"
            className={'shelf-favorites-toggle pk-touch-target ' + (favoritesOnly ? 'is-active' : '')}>
            <Heart size={16} fill={favoritesOnly ? 'currentColor' : 'none'} aria-hidden="true" /> Favorites
          </button>
        </div>
      </div>
      {availableShelves.length === 0 ? <div className="py-14 text-center">
          <h2 className="font-display text-xl font-semibold text-ink">{entries.length === 0 ? 'Your shelf is empty' : 'No stories match this view'}</h2>
          {entries.length === 0 ? <Link href="/explore" className={buttonClasses({ variant: 'primary', size: 'md' }) + ' mt-4'}>Explore</Link> :
            <button type="button" onClick={resetFilters} className="mt-3 text-sm text-accent hover:underline">Clear filters</button>}
        </div> :
        <>
        <div className="shelf-format-tabs" role="group" aria-label="Shelf formats"
          onKeyDown={event => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
            const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
            if (index < 0) return;
            event.preventDefault();
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
              (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
            buttons[next].focus();
          }}>
          {shelves.map(shelf => {
            const Icon = formatIcons[shelf.id];
            return <button type="button" key={shelf.id} aria-pressed={selectedFormat === shelf.id}
              onClick={() => selectFormat(shelf.id)} className={selectedFormat === shelf.id ? 'is-active' : ''}>
              <Icon size={16} aria-hidden="true" /><span>{shelf.label}</span><small>{shelf.entries.length}</small>
            </button>;
          })}
        </div>
        <ShelfWall groups={displayedShelves} getCover={cover} readStorage={mounted} selectedId={selectedId} searching={searching}
          onSelect={(entry, anchor, keyboard) => {
            setPreviewAnchor(anchor ?? null); setKeyboardSelection(Boolean(keyboard)); setSelectedId(entry.storyId);
          }} />
        </>}
    {selected && previewAnchor && <SelectedBookDetails key={selected.storyId} anchor={previewAnchor} keyboardSelection={keyboardSelection} entry={selected} coverUrl={cover(selected)}
      displayCategory={formats[selected.storyId] ?? selected.displayCategory ?? (selected.mediaType === 'anime' ? 'unclassified' : selected.mediaType)}
      year={yearMap[selected.storyId]} synopsis={synopsisMap[selected.storyId]} isFavorite={favorites.has(selected.storyId)}
      mounted={mounted} onClose={() => setSelectedId(null)} onToggleFavorite={() => toggleFavorite(selected.storyId)}
      onUpdateStatus={status => updateStatus(selected.storyId, status)} onSetRating={rating => setRating(selected.storyId, rating)}
      onResetProgress={() => setProgress(selected.storyId, 0)} onRemove={() => { removeEntry(selected.storyId); setSelectedId(null); }} />}
    </section>
  </div>;
}
