'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Bookmark,
  Download,
  Heart,
  Library,
  List as ListIcon,
  Minus,
  Play,
  Plus,
  Search,
  Shuffle,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { useShelf } from '@/lib/store/shelfStore';
import { getFavoriteIds, toggleFavoriteStory } from '@/lib/store/personalization';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import type { MediaType, ShelfEntry, ShelfStatus } from '@/types/story';

function TiltBookCover({ children }: { children: React.ReactNode }) {
  const [tilt, setTilt] = useState<{ rx: number; ry: number; sx: number; sy: number } | null>(null);

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 7,
      ry: (px - 0.5) * 7,
      sx: Math.round(px * 100),
      sy: Math.round(py * 100),
    });
  };

  return (
    <div
      onPointerMove={onPointerMove}
      onPointerLeave={() => setTilt(null)}
      style={
        tilt
          ? {
              transform: `perspective(900px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) translateY(-6px)`,
            }
          : undefined
      }
      className="relative overflow-hidden rounded-t-xl rounded-b-[3px] border border-border bg-surface shadow-[0_12px_24px_rgba(0,0,0,0.34)] transition-transform duration-200 ease-out will-change-transform"
    >
      {children}
      {tilt && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            background: `radial-gradient(circle at ${tilt.sx}% ${tilt.sy}%, rgba(229, 154, 82, 0.16), transparent 62%)`,
          }}
        />
      )}
    </div>
  );
}

const VIEW_STORAGE_KEY = 'pokayori:shelf:view';
type ShelfViewMode = 'bookshelf' | 'ledger';
type ShelfFilterStatus = 'all' | 'in_progress' | 'plan_to' | 'completed' | 'favorites';

const STATUS_TABS: { value: ShelfFilterStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'in_progress', label: 'Watching & Reading' },
  { value: 'plan_to', label: 'Planned' },
  { value: 'completed', label: 'Completed' },
  { value: 'favorites', label: 'Favorites' },
];

const STATUS_OPTIONS: { value: ShelfStatus; label: string }[] = [
  { value: 'in_progress', label: 'In Progress' },
  { value: 'plan_to', label: 'Planned' },
  { value: 'completed', label: 'Completed' },
  { value: 'paused', label: 'Paused' },
  { value: 'dropped', label: 'Dropped' },
];

const FORMAT_SHORT: Record<MediaType, string> = {
  movie: 'Film',
  tv: 'Series',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

function getResumeLabel(entry: ShelfEntry): string {
  const isReader = entry.mediaType === 'manga' || entry.mediaType === 'manhwa';
  if (entry.mediaType === 'movie') return entry.progress > 0 ? 'Resume' : 'Watch';
  if (isReader) return entry.progress > 0 ? `Ch ${entry.progress}` : 'Read';
  return entry.progress > 0 ? `Ep ${entry.progress}` : 'Watch';
}

function getProgressPercent(entry: ShelfEntry): number {
  if (entry.status === 'completed') return 100;
  if (!entry.totalUnits || entry.totalUnits <= 0) {
    return entry.progress > 0 ? 30 : 0;
  }
  return Math.min(100, Math.round((entry.progress / entry.totalUnits) * 100));
}

function chunkEntries<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
}

export function ShelfClient({
  coverOverrides = {},
  totals,
}: {
  totals?: Record<string, { totalUnits: number | null; finalTotal: boolean }>;
  coverOverrides?: Record<string, string>;
} = {}) {
  const {
    entries,
    customLists,
    mounted,
    syncTotals,
    updateStatus,
    setProgress,
    incrementProgress,
    decrementProgress,
    setRating,
    setNote,
    removeEntry,
    createCustomList,
    deleteCustomList,
    toggleItemInList,
    exportShelfJson,
    importShelfJson,
  } = useShelf();

  useEffect(() => {
    if (mounted && totals) syncTotals(totals);
  }, [mounted, totals, syncTotals]);

  const [statusFilter, setStatusFilter] = useState<ShelfFilterStatus>('all');
  const [listFilter, setListFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ShelfViewMode>('bookshelf');
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set());
  const [editing, setEditing] = useState<string | null>(null);
  const [progressEditId, setProgressEditId] = useState<string | null>(null);
  const [progressDraft, setProgressDraft] = useState('');
  const [tonightsPickId, setTonightsPickId] = useState<string | null>(null);
  const [newListName, setNewListName] = useState('');
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const statusStripRef = useRef<HTMLDivElement>(null);
  const statusEdges = useScrollEdges(statusStripRef, [entries.length, customLists.length, statusFilter]);

  useEffect(() => {
    if (!mounted) return;
    setFavoriteIds(getFavoriteIds());
    try {
      const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (saved === 'bookshelf' || saved === 'ledger') {
        setViewMode(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, [mounted]);

  const handleViewChange = (mode: ShelfViewMode) => {
    setViewMode(mode);
    try {
      window.localStorage.setItem(VIEW_STORAGE_KEY, mode);
    } catch {
      // Ignore storage errors
    }
  };

  const handleToggleFavorite = (storyId: string) => {
    const { favorites } = toggleFavoriteStory(storyId);
    setFavoriteIds(favorites);
  };

  const statusCounts = useMemo(() => {
    const counts: Record<ShelfFilterStatus, number> = {
      all: entries.length,
      in_progress: 0,
      plan_to: 0,
      completed: 0,
      favorites: 0,
    };
    for (const e of entries) {
      if (e.status === 'in_progress') counts.in_progress += 1;
      else if (e.status === 'plan_to') counts.plan_to += 1;
      else if (e.status === 'completed') counts.completed += 1;
      if (favoriteIds.has(e.storyId)) counts.favorites += 1;
    }
    return counts;
  }, [entries, favoriteIds]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((e) => {
      if (statusFilter === 'favorites') {
        if (!favoriteIds.has(e.storyId)) return false;
      } else if (statusFilter !== 'all' && e.status !== statusFilter) {
        return false;
      }
      if (listFilter !== 'all' && !e.customListIds.includes(listFilter)) return false;
      if (q && !e.title.toLowerCase().includes(q) && !e.note.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [entries, statusFilter, listFilter, searchQuery, favoriteIds]);

  const pickableEntries = useMemo(() => {
    const pool = entries.filter((e) => e.status === 'in_progress' || e.status === 'plan_to');
    return pool.length > 0 ? pool : entries;
  }, [entries]);

  const tonightsPick = useMemo(
    () => (tonightsPickId ? entries.find((e) => e.storyId === tonightsPickId) ?? null : null),
    [entries, tonightsPickId]
  );

  const handlePickForTonight = () => {
    if (!pickableEntries.length) return;
    const pool =
      pickableEntries.length > 1 && tonightsPickId
        ? pickableEntries.filter((e) => e.storyId !== tonightsPickId)
        : pickableEntries;
    const choice = pool[Math.floor(Math.random() * pool.length)] ?? pickableEntries[0];
    setTonightsPickId(choice.storyId);
  };

  const commitProgressEdit = (entry: ShelfEntry) => {
    const parsed = Number(progressDraft);
    if (progressDraft.trim() !== '' && Number.isFinite(parsed) && parsed >= 0) {
      setProgress(entry.storyId, parsed);
    }
    setProgressEditId(null);
  };

  const handleExport = () => {
    const json = exportShelfJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pokayori-shelf-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = importShelfJson(text);
    if (!res.ok) {
      setImportError(res.error ?? 'Could not import backup file.');
    } else {
      setStatusFilter('all');
      setListFilter('all');
      setSearchQuery('');
      setEditing(null);
      setArchiveOpen(false);
    }
    e.target.value = '';
  };

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;
    createCustomList(newListName);
    setNewListName('');
  };

  const clearFilters = () => {
    setStatusFilter('all');
    setListFilter('all');
    setSearchQuery('');
  };

  if (!mounted) {
    return <div className="py-20 text-center text-sm text-muted">Opening your shelf…</div>;
  }

  const hasFilters = Boolean(statusFilter !== 'all' || listFilter !== 'all' || searchQuery.trim());
  const shelfRows = chunkEntries(filteredEntries, 5);
  const fieldClass =
    'h-10 min-w-0 rounded-lg border border-border bg-bg px-3 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none';

  return (
    <div className="space-y-7">
      {/* Calm, Minimal Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-baseline gap-3">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-ink">
            My Shelf
          </h1>
          {entries.length > 0 && (
            <span className="font-display text-sm italic text-muted">
              {entries.length} {entries.length === 1 ? 'story' : 'stories'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-4">
          {pickableEntries.length > 0 && (
            <button
              type="button"
              onClick={handlePickForTonight}
              className="inline-flex min-h-10 items-center gap-1.5 text-xs font-medium text-accent transition-opacity hover:opacity-80 active:scale-95"
            >
              <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
              Tonight&apos;s Pick
            </button>
          )}

          {entries.length > 0 && (
            <div
              role="group"
              aria-label="Shelf view mode"
              className="inline-flex items-center rounded-xl border border-border bg-surface p-0.5"
            >
              <button
                type="button"
                aria-label="Bookshelf view"
                title="Bookshelf view"
                aria-pressed={viewMode === 'bookshelf'}
                onClick={() => handleViewChange('bookshelf')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                  viewMode === 'bookshelf'
                    ? 'bg-elevated font-semibold text-ink'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <Library
                  className={`h-3.5 w-3.5 ${viewMode === 'bookshelf' ? 'text-accent' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">Shelf</span>
              </button>
              <button
                type="button"
                aria-label="List view"
                title="List view"
                aria-pressed={viewMode === 'ledger'}
                onClick={() => handleViewChange('ledger')}
                className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                  viewMode === 'ledger'
                    ? 'bg-elevated font-semibold text-ink'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <ListIcon
                  className={`h-3.5 w-3.5 ${viewMode === 'ledger' ? 'text-accent' : ''}`}
                  aria-hidden="true"
                />
                <span className="hidden sm:inline">List</span>
              </button>
            </div>
          )}

          <button
            type="button"
            aria-expanded={archiveOpen}
            aria-controls="shelf-archive-drawer"
            onClick={() => setArchiveOpen((v) => !v)}
            className="min-h-10 text-xs font-medium text-muted transition-colors hover:text-ink"
          >
            {archiveOpen ? 'Done' : 'Archive'}
          </button>
        </div>
      </div>

      {/* Tucked-away Collections & Backup Drawer */}
      {archiveOpen && (
        <div
          id="shelf-archive-drawer"
          className="animate-pk-fade grid gap-6 border-y border-border py-5 sm:grid-cols-2 sm:gap-10"
        >
          <div className="min-w-0 space-y-2.5">
            <h2 className="font-display text-base font-semibold text-ink">Collections</h2>
            <form onSubmit={handleCreateList} className="flex gap-2">
              <input
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="New collection name..."
                aria-label="New custom list name"
                className={`${fieldClass} flex-1`}
              />
              <button
                type="submit"
                disabled={!newListName.trim()}
                className="h-10 px-3 text-xs font-semibold text-accent disabled:opacity-40"
              >
                Create
              </button>
            </form>
            {customLists.length > 0 && (
              <div className="divide-y divide-border">
                {customLists.map((list) => (
                  <div key={list.id} className="flex items-center justify-between gap-2 py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setListFilter(list.id);
                        setArchiveOpen(false);
                      }}
                      className="min-h-10 flex-1 truncate text-left text-xs font-medium text-ink hover:text-accent"
                    >
                      {list.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete list ${list.name}`}
                      onClick={() => {
                        if (listFilter === list.id) setListFilter('all');
                        deleteCustomList(list.id);
                      }}
                      className="flex h-10 w-10 items-center justify-center text-muted hover:text-rose"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2.5 border-l-2 border-accent pl-4">
            <h2 className="font-display text-base font-semibold text-ink">Backup</h2>
            <p className="text-xs text-muted">
              Save or restore your shelf as a local JSON file.
            </p>
            <div className="flex flex-wrap items-center gap-5 pt-1 text-xs font-medium text-accent">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex min-h-10 items-center gap-1.5 hover:underline"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-10 items-center gap-1.5 hover:underline"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Import JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                aria-label="Import Pokayori shelf JSON backup"
                className="hidden"
              />
            </div>
            {importError && (
              <p role="alert" className="text-xs font-medium text-rose">
                {importError}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Tonight's Pick Strip (only shown when requested) */}
      {tonightsPick && (
        <div
          role="region"
          aria-label="Tonight's pick"
          className="animate-pk-fade relative flex flex-col gap-4 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:px-5"
        >
          <span
            aria-hidden="true"
            className="absolute inset-y-3 left-0 w-[2.5px] rounded-r-full bg-accent"
          />
          <Link
            href={`/story/${tonightsPick.storyId}?open=1`}
            className="h-20 w-14 shrink-0 overflow-hidden rounded-lg bg-bg"
          >
            <SafeCoverImage
              src={coverOverrides[tonightsPick.storyId] || tonightsPick.coverImage}
              alt={tonightsPick.title}
              mediaType={tonightsPick.mediaType}
              className="h-full w-full"
            />
          </Link>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-[10px] font-medium uppercase tracking-widest text-accent">
              Tonight&apos;s Pick
            </p>
            <h2 className="truncate font-display text-lg font-semibold text-ink">
              {tonightsPick.title}
            </h2>
            <p className="text-xs text-muted">
              {FORMAT_SHORT[tonightsPick.mediaType]} ·{' '}
              {tonightsPick.progress > 0
                ? `${tonightsPick.progress}${tonightsPick.totalUnits ? ` / ${tonightsPick.totalUnits}` : ''} ${tonightsPick.unitLabel}`
                : 'Ready to begin'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/story/${tonightsPick.storyId}?open=1`}
              className={buttonClasses({ size: 'sm' }) + ' min-h-10'}
            >
              {tonightsPick.mediaType === 'manga' || tonightsPick.mediaType === 'manhwa' ? (
                <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              )}
              {getResumeLabel(tonightsPick)} now
            </Link>
            {pickableEntries.length > 1 && (
              <button
                type="button"
                onClick={handlePickForTonight}
                className="min-h-10 px-2 text-xs font-medium text-muted hover:text-ink"
              >
                Another
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss tonight's pick"
              onClick={() => setTonightsPickId(null)}
              className="flex h-10 w-10 items-center justify-center text-muted hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Empty Shelf */}
      {!entries.length ? (
        <div className="mx-auto max-w-md py-16 text-center">
          <Bookmark className="mx-auto h-7 w-7 text-accent" aria-hidden="true" />
          <h2 className="mt-4 font-display text-2xl font-semibold text-ink">
            Your shelf is waiting for its first story
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Save anything you&apos;re watching or reading from Explore and it&apos;ll rest right here.
          </p>
          <Link href="/explore" className={buttonClasses({ size: 'md' }) + ' mt-6 min-h-11'}>
            Explore stories
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {/* ONE Single Unified Filter Line (Status tabs left, slim search right) */}
          <div className="flex flex-col gap-3 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative min-w-0 flex-1">
            <div ref={statusStripRef} className="no-scrollbar flex items-center gap-5 overflow-x-auto pr-6">
              {STATUS_TABS.map((item) => {
                const active = statusFilter === item.value && listFilter === 'all';
                const count = statusCounts[item.value];
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setStatusFilter(item.value);
                      setListFilter('all');
                    }}
                    className={`relative flex min-h-9 shrink-0 items-baseline gap-1.5 text-xs transition-colors ${
                      active ? 'font-semibold text-ink' : 'font-medium text-muted hover:text-ink'
                    }`}
                  >
                    <span>{item.label}</span>
                    {count > 0 && (
                      <span
                        className={`font-display text-xs italic tabular-nums ${
                          active ? 'text-accent' : 'text-muted'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 -bottom-3 h-[2px] rounded-full bg-accent"
                      />
                    )}
                  </button>
                );
              })}

              {customLists.map((list) => {
                const active = listFilter === list.id;
                return (
                  <button
                    key={list.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      setStatusFilter('all');
                      setListFilter(active ? 'all' : list.id);
                    }}
                    className={`relative flex min-h-9 shrink-0 items-baseline text-xs transition-colors ${
                      active ? 'font-semibold text-accent' : 'font-medium text-muted hover:text-ink'
                    }`}
                  >
                    {list.name}
                    {active && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 -bottom-3 h-[2px] rounded-full bg-accent"
                      />
                    )}
                  </button>
                );
              })}
            </div>
            {statusEdges.canScrollLeft && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-bg to-transparent" />
            )}
            {statusEdges.canScrollRight && (
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-bg to-transparent" />
            )}
            </div>

            <div className="relative w-full sm:w-52">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter shelf..."
                aria-label="Filter shelf entries"
                className="h-9 w-full rounded-xl border border-border bg-surface pl-8 pr-3 text-xs text-ink placeholder:text-muted focus:border-accent focus:outline-none"
              />
            </div>
          </div>

          {/* Filtered Empty State */}
          {!filteredEntries.length ? (
            <div className="py-12 text-center">
              <p className="text-sm text-muted">Nothing here yet.</p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-3 text-xs font-medium text-accent hover:underline"
                >
                  Show all stories
                </button>
              )}
            </div>
          ) : viewMode === 'bookshelf' ? (
            /* SIGNATURE COZY BOOKSHELF — Clean, tactile, love-at-first-sight */
            <div className="space-y-10 pt-2">
              {shelfRows.map((row, rowIndex) => (
                <div key={rowIndex}>
                  <div className="grid grid-cols-2 gap-x-5 gap-y-6 px-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                    {row.map((entry) => {
                      const id = entry.storyId;
                      const isFav = favoriteIds.has(id);
                      const pct = getProgressPercent(entry);
                      const isOpen = editing === id;
                      const progressText =
                        entry.progress +
                        (entry.totalUnits ? ` / ${entry.totalUnits}` : '') +
                        ` ${entry.unitLabel}`;
                      return (
                        <article key={id} className="group flex min-w-0 flex-col">
                          {/* Clean Book Cover resting on the shelf with subtle desktop 3D tilt */}
                          <TiltBookCover>
                            <Link href={`/story/${id}`} tabIndex={-1} aria-hidden="true" className="block aspect-[2/3] w-full">
                              <SafeCoverImage
                                src={coverOverrides[id] || entry.coverImage}
                                alt={entry.title}
                                mediaType={entry.mediaType}
                                className="h-full w-full"
                              />
                            </Link>

                            {/* Quiet hover-reveal favorite heart (stays visible when favorited) */}
                            <button
                              type="button"
                              aria-label={isFav ? `Remove ${entry.title} from favorites` : `Favorite ${entry.title}`}
                              aria-pressed={isFav}
                              onClick={() => handleToggleFavorite(id)}
                              className={`absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-bg transition-all duration-150 active:scale-90 ${
                                isFav ? 'opacity-95' : 'opacity-0 group-hover:opacity-90 focus:opacity-100'
                              }`}
                            >
                              <Heart
                                className={`h-3.5 w-3.5 ${isFav ? 'fill-accent text-accent' : 'text-ink'}`}
                                aria-hidden="true"
                              />
                            </button>

                            {/* Thin amber bookmark progress track at the base of the cover */}
                            <div
                              aria-hidden="true"
                              className="absolute inset-x-0 bottom-0 h-[3px] bg-bg"
                            >
                              <div
                                className="h-full bg-accent transition-[width] duration-300"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </TiltBookCover>

                          {/* Minimal, breathable caption below the book */}
                          <div className="mt-3 space-y-1 pb-4">
                            <Link
                              href={`/story/${id}`}
                              className="line-clamp-1 block font-display text-sm font-semibold text-ink transition-colors hover:text-accent"
                            >
                              {entry.title}
                            </Link>
                            <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                              <span className="truncate tabular-nums">{progressText}</span>
                              <div className="flex shrink-0 items-center gap-2">
                                <Link
                                  href={`/story/${id}?open=1`}
                                  className="font-semibold text-accent hover:underline"
                                >
                                  {getResumeLabel(entry)} →
                                </Link>
                                <button
                                  type="button"
                                  aria-expanded={isOpen}
                                  aria-label={(isOpen ? 'Close details for ' : 'Edit ') + entry.title}
                                  onClick={() => setEditing(isOpen ? null : id)}
                                  className="text-muted opacity-0 transition-opacity hover:text-ink group-hover:opacity-100 focus:opacity-100"
                                >
                                  {isOpen ? 'Done' : 'Edit'}
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>

                  {/* Warm Cozy Shelf Ledge */}
                  <div
                    aria-hidden="true"
                    className="h-2.5 w-full rounded-b-lg border-t-2 border-border bg-surface shadow-[0_8px_18px_rgba(0,0,0,0.28)]"
                  />
                </div>
              ))}

              {/* Quiet Inline Editor when Edit is clicked */}
              {editing && (() => {
                const activeEntry = filteredEntries.find((e) => e.storyId === editing);
                if (!activeEntry) return null;
                return (
                  <div className="animate-pk-fade space-y-4 rounded-2xl border border-border bg-surface p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-ink">
                        {activeEntry.title}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setEditing(null)}
                        className="text-xs font-medium text-accent hover:underline"
                      >
                        Done
                      </button>
                    </div>
                    <EntryEditor
                      entry={activeEntry}
                      customLists={customLists}
                      fieldClass={fieldClass}
                      onUpdateStatus={(s) => updateStatus(activeEntry.storyId, s)}
                      onSetRating={(r) => setRating(activeEntry.storyId, r)}
                      onSetNote={(n) => setNote(activeEntry.storyId, n)}
                      onToggleList={(listId) => toggleItemInList(activeEntry.storyId, listId)}
                      onRemove={() => {
                        setEditing(null);
                        removeEntry(activeEntry.storyId);
                      }}
                    />
                  </div>
                );
              })()}
            </div>
          ) : (
            /* CALM EDITORIAL LIST VIEW */
            <div className="divide-y divide-border">
              {filteredEntries.map((entry) => {
                const id = entry.storyId;
                const open = editing === id;
                const isFav = favoriteIds.has(id);
                const isEditingProgress = progressEditId === id;
                const pct = getProgressPercent(entry);
                const progressText =
                  entry.progress +
                  (entry.totalUnits ? ` / ${entry.totalUnits}` : '') +
                  ` ${entry.unitLabel}`;
                return (
                  <div key={id} className="py-4 first:pt-0">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-5">
                      <div className="flex min-w-0 flex-1 items-center gap-4">
                        <Link
                          href={`/story/${id}`}
                          tabIndex={-1}
                          aria-hidden="true"
                          className="h-20 w-14 shrink-0 overflow-hidden rounded-lg border border-border bg-surface"
                        >
                          <SafeCoverImage
                            src={coverOverrides[id] || entry.coverImage}
                            alt={entry.title}
                            mediaType={entry.mediaType}
                            className="h-full w-full"
                          />
                        </Link>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex items-center gap-2">
                            <Link
                              href={`/story/${id}`}
                              className="truncate font-display text-base font-semibold text-ink hover:text-accent"
                            >
                              {entry.title}
                            </Link>
                            {entry.rating && (
                              <span className="inline-flex shrink-0 items-center gap-0.5 text-xs text-accent">
                                <Star className="h-3 w-3 fill-accent" aria-hidden="true" />
                                {entry.rating}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 text-xs text-muted">
                            <span>{FORMAT_SHORT[entry.mediaType]}</span>
                            <Link
                              href={`/story/${id}?open=1`}
                              className="font-medium text-accent hover:underline"
                            >
                              {getResumeLabel(entry)} →
                            </Link>
                          </div>
                          <div className="h-1 w-full max-w-[12rem] overflow-hidden rounded-full bg-surface">
                            <div
                              className="h-full rounded-full bg-accent transition-[width] duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 sm:justify-end sm:gap-3.5">
                        <select
                          aria-label={`Status for ${entry.title}`}
                          value={entry.status}
                          onChange={(e) => updateStatus(id, e.target.value as ShelfStatus)}
                          className="h-9 max-w-[7.25rem] shrink-0 rounded-lg border border-border bg-surface px-2 py-1 text-xs leading-none text-ink focus:border-accent focus:outline-none sm:max-w-none sm:px-2.5"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>

                        <div className="flex shrink-0 items-center gap-0.5 text-xs tabular-nums text-ink sm:gap-1">
                          <button
                            type="button"
                            onClick={() => decrementProgress(id)}
                            disabled={!entry.progress}
                            aria-label={`Decrease progress for ${entry.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-ink disabled:opacity-35 sm:h-9 sm:w-9"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>

                          {isEditingProgress ? (
                            <input
                              autoFocus
                              inputMode="numeric"
                              aria-label={`Set progress for ${entry.title}`}
                              value={progressDraft}
                              onChange={(e) => setProgressDraft(e.target.value.replace(/\D/g, '').slice(0, 5))}
                              onBlur={() => commitProgressEdit(entry)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitProgressEdit(entry);
                                if (e.key === 'Escape') setProgressEditId(null);
                              }}
                              className="h-8 w-14 rounded-md border border-accent bg-bg px-1.5 text-center text-xs text-ink focus:outline-none sm:w-16 sm:px-2"
                            />
                          ) : (
                            <button
                              type="button"
                              title="Click to jump to an exact episode or chapter"
                              aria-label={`Jump progress for ${entry.title}, currently ${progressText}`}
                              onClick={() => {
                                setProgressEditId(id);
                                setProgressDraft(String(entry.progress));
                              }}
                              className="min-h-8 min-w-[4.25rem] rounded-lg px-1.5 text-center text-xs font-medium text-ink hover:bg-surface hover:text-accent sm:min-h-9 sm:min-w-[5rem] sm:px-2"
                            >
                              {progressText}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => incrementProgress(id)}
                            disabled={entry.totalUnits !== null && entry.progress >= entry.totalUnits}
                            aria-label={`Increase progress for ${entry.title}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-accent hover:bg-surface disabled:text-muted disabled:opacity-35 sm:h-9 sm:w-9"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            aria-label={isFav ? `Remove ${entry.title} from favorites` : `Favorite ${entry.title}`}
                            aria-pressed={isFav}
                            onClick={() => handleToggleFavorite(id)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface hover:text-accent sm:h-9 sm:w-9"
                          >
                            <Heart
                              className={`h-4 w-4 ${isFav ? 'fill-accent text-accent' : ''}`}
                              aria-hidden="true"
                            />
                          </button>

                          <button
                            type="button"
                            aria-expanded={open}
                            aria-label={(open ? 'Done editing ' : 'Edit ') + entry.title}
                            onClick={() => setEditing(open ? null : id)}
                            className="min-h-8 shrink-0 px-1.5 text-xs font-medium text-accent hover:underline sm:min-h-9"
                          >
                            {open ? 'Done' : 'Edit'}
                          </button>
                        </div>
                      </div>
                    </div>

                    {open && (
                      <div className="animate-pk-fade mt-4 border-l-2 border-accent pl-4 sm:ml-[4.5rem] sm:max-w-2xl">
                        <EntryEditor
                          entry={entry}
                          customLists={customLists}
                          fieldClass={fieldClass}
                          onUpdateStatus={(s) => updateStatus(id, s)}
                          onSetRating={(r) => setRating(id, r)}
                          onSetNote={(n) => setNote(id, n)}
                          onToggleList={(listId) => toggleItemInList(id, listId)}
                          onRemove={() => {
                            setEditing(null);
                            removeEntry(id);
                          }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function EntryEditor({
  entry,
  customLists,
  fieldClass,
  onUpdateStatus,
  onSetRating,
  onSetNote,
  onToggleList,
  onRemove,
}: {
  entry: ShelfEntry;
  customLists: { id: string; name: string }[];
  fieldClass: string;
  onUpdateStatus: (status: ShelfStatus) => void;
  onSetRating: (rating: number | null) => void;
  onSetNote: (note: string) => void;
  onToggleList: (listId: string) => void;
  onRemove: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <select
          aria-label={`Edit status for ${entry.title}`}
          value={entry.status}
          onChange={(e) => onUpdateStatus(e.target.value as ShelfStatus)}
          className="h-9 rounded-lg border border-border bg-bg px-3 py-1 text-xs leading-none text-ink focus:border-accent focus:outline-none"
        >
          {STATUS_OPTIONS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>

        <div className="flex items-center" role="group" aria-label={`Rating for ${entry.title}`}>
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => onSetRating(entry.rating === star ? null : star)}
              aria-label={`Rate ${entry.title} ${star} out of 5`}
              aria-pressed={entry.rating === star}
              className="flex h-10 w-10 items-center justify-center rounded-lg transition-transform hover:scale-110 active:scale-95"
            >
              <Star
                className={`h-4 w-4 ${(entry.rating ?? 0) >= star ? 'fill-accent text-accent' : 'text-muted'}`}
                aria-hidden="true"
              />
            </button>
          ))}
        </div>
      </div>

      <textarea
        rows={2}
        value={entry.note}
        onChange={(e) => onSetNote(e.target.value)}
        placeholder="Jot down a thought or where you left off..."
        aria-label={`Personal note for ${entry.title}`}
        className={`${fieldClass} h-auto w-full py-2`}
      />

      {customLists.length > 0 && (
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {customLists.map((list) => (
            <label
              key={list.id}
              className="flex min-h-9 cursor-pointer items-center gap-2 text-xs text-ink"
            >
              <input
                type="checkbox"
                checked={entry.customListIds.includes(list.id)}
                onChange={() => onToggleList(list.id)}
                className="accent-accent"
              />
              {list.name}
            </label>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${entry.title} from shelf`}
        className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-rose hover:underline"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
        Remove from shelf
      </button>
    </div>
  );
}
