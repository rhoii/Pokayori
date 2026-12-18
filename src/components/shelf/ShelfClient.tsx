'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  BookOpen,
  Download,
  MoreHorizontal,
  Play,
  Search,
  Shuffle,
  Upload,
  X,
} from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { TABS, matchesTab, type CatalogTab } from '@/components/catalog/formats';
import { useDragScroll } from '@/lib/hooks/useDragScroll';
import {
  getFavoriteIds,
  replaceFavoriteIds,
  toggleFavoriteStory,
} from '@/lib/store/personalization';
import { useShelf } from '@/lib/store/shelfStore';
import type { MediaType, ShelfEntry } from '@/types/story';
import {
  PhysicalBook,
  ShelfTrailingPlant,
  WoodenBookend,
  type BookPresentation,
  isWatchableMedia,
} from './PhysicalBook';
import { BookshelfPreviewModal } from './BookshelfPreviewModal';

const FORMAT_FILTER_OPTIONS = [
  { value: 'all', label: 'All Formats' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'TV Series' },
  { value: 'anime', label: 'Anime' },
  { value: 'manga', label: 'Manga' },
  { value: 'manhwa', label: 'Manhwa' },
];

type StatusFilter = 'all' | 'in_progress' | 'plan_to' | 'favorites' | 'completed';

const STATUS_FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'plan_to', label: 'Saved for later' },
  { id: 'favorites', label: 'Favorites' },
  { id: 'completed', label: 'Completed' },
];

interface ShelfPlankRowProps {
  items: ShelfEntry[];
  isSmallCollection: boolean;
  isTinyCollection: boolean;
  isFirstRow: boolean;
  selectedId: string | null;
  favorites: Set<string>;
  yearMap: Record<string, number>;
  getCover: (e: ShelfEntry) => string | null;
  onSelect: (e: ShelfEntry) => void;
  onToggleFavorite: (storyId: string) => void;
  onUpdateStatus: (storyId: string, status: import('@/types/story').ShelfStatus) => void;
  onRemove: (storyId: string) => void;
}

function ShelfPlankRow({
  items,
  isSmallCollection,
  isTinyCollection,
  isFirstRow,
  selectedId,
  favorites,
  yearMap,
  getCover,
  onSelect,
  onToggleFavorite,
  onUpdateStatus,
  onRemove,
}: ShelfPlankRowProps) {
  const { rail, dragging, dragProps } = useDragScroll<HTMLDivElement>();

  return (
    <div
      className={`relative pt-4 sm:pt-6 ${
        isTinyCollection ? 'mx-auto w-full max-w-[640px]' : 'w-full'
      }`}
    >
      {/* Books resting directly on the shelf top plane */}
      <div
        ref={rail}
        {...dragProps}
        className={`no-scrollbar relative z-10 -mb-[5px] flex items-end gap-3 overflow-x-auto px-5 pb-0.5 sm:gap-4 sm:px-8 ${
          isSmallCollection ? 'justify-center sm:justify-start' : ''
        } ${dragging ? 'cursor-grabbing' : 'cursor-grab sm:cursor-default'}`}
      >
        {isSmallCollection && items.length >= 1 && <WoodenBookend side="left" />}

        {items.map((entry, idx) => {
          const presentation: BookPresentation = isSmallCollection
            ? 'front'
            : idx === 0 || idx === 1 || idx % 4 === 0
              ? 'front'
              : 'spine';

          const leanDeg =
            !isSmallCollection && presentation === 'spine' && idx === items.length - 1
              ? -2.5
              : 0;

          return (
            <PhysicalBook
              key={entry.storyId}
              entry={entry}
              coverUrl={getCover(entry)}
              year={yearMap[entry.storyId]}
              isFavorite={favorites.has(entry.storyId)}
              presentation={presentation}
              leanDeg={leanDeg}
              selected={selectedId === entry.storyId}
              isDragging={dragging}
              onSelect={onSelect}
              onToggleFavorite={onToggleFavorite}
              onUpdateStatus={onUpdateStatus}
              onRemove={onRemove}
            />
          );
        })}

        {isSmallCollection && items.length >= 2 && <WoodenBookend side="right" />}

        {isFirstRow && items.length <= 5 && (
          <div className="ml-auto hidden pl-6 md:block">
            <ShelfTrailingPlant />
          </div>
        )}
      </div>

      {/* Perspective wooden shelf: angled top plane + front bevel edge + diffused wall shadow */}
      <div aria-hidden="true" className="pk-shelf-plank-wrap relative z-0">
        <div className="pk-shelf-top-plane mx-2 rounded-t-[2px] sm:mx-3" />
        <div className="pk-shelf-front-edge relative flex items-center justify-end rounded-[2px] px-6 sm:px-8">
          {isFirstRow && (
            <span className="font-display text-[8px] tracking-[0.28em] text-[#f2ebe1]/25 uppercase select-none">
              Pokayori
            </span>
          )}
        </div>
        <div className="pk-shelf-ledge-shadow pointer-events-none mx-2 h-6 opacity-80 sm:mx-3" />
      </div>
    </div>
  );
}

export function ShelfClient({
  coverOverrides = {},
  yearMap = {},
  alternativeTitlesMap = {},
  synopsisMap = {},
  totals = {},
}: {
  coverOverrides?: Record<string, string>;
  backdropOverrides?: Record<string, string>;
  yearMap?: Record<string, number>;
  alternativeTitlesMap?: Record<string, string[]>;
  synopsisMap?: Record<string, string>;
  totals?: Record<string, { totalUnits: number | null; finalTotal: boolean }>;
}) {
  const { showToast } = useToast();
  const {
    entries,
    customLists,
    mounted,
    toast,
    clearToast,
    syncTotals,
    updateStatus,
    setProgress,
    setRating,
    removeEntry,
    undoRemove,
    importShelfJson,
  } = useShelf();

  const [tab, setTab] = useState<CatalogTab>('all');
  const [format, setFormat] = useState<MediaType | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(() => new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tonightsPick, setTonightsPick] = useState<ShelfEntry | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const overflowRef = useRef<HTMLDivElement>(null);
  const tabButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [underline, setUnderline] = useState<{ left: number; width: number }>({ left: 0, width: 0 });

  useEffect(() => {
    if (!mounted) return;
    syncTotals(totals);
    setFavorites(getFavoriteIds());
    const onFav = () => setFavorites(getFavoriteIds());
    window.addEventListener('pokayori:favorites-changed', onFav);
    return () => window.removeEventListener('pokayori:favorites-changed', onFav);
  }, [mounted, syncTotals, totals]);

  useLayoutEffect(() => {
    const activeIdx = TABS.findIndex((t) => t.id === tab);
    const btn = tabButtonRefs.current[activeIdx];
    if (btn) {
      setUnderline({ left: btn.offsetLeft, width: btn.offsetWidth });
    }
  }, [tab]);

  useEffect(() => {
    if (!overflowOpen) return;
    const onDown = (e: MouseEvent) => {
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
        setOverflowOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOverflowOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [overflowOpen]);

  const handleToggleFavorite = (storyId: string) => {
    toggleFavoriteStory(storyId);
    setFavorites(getFavoriteIds());
  };

  // Preserve stable shelf ordering by updatedAt / status
  const activeEntries = useMemo(() => {
    return entries.filter((entry) => {
      if (!showArchived && entry.status === 'dropped') return false;
      if (!matchesTab(tab, entry.mediaType)) return false;
      if (format !== 'all' && entry.mediaType !== format) return false;
      return true;
    });
  }, [entries, showArchived, tab, format]);

  const visibleEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeEntries
      .filter((entry) => {
        if (statusFilter === 'in_progress' && entry.status !== 'in_progress') return false;
        if (statusFilter === 'plan_to' && entry.status !== 'plan_to') return false;
        if (statusFilter === 'completed' && entry.status !== 'completed') return false;
        if (statusFilter === 'favorites' && !favorites.has(entry.storyId)) return false;
        if (!q) return true;
        if (entry.title.toLowerCase().includes(q)) return true;
        const alts = alternativeTitlesMap[entry.storyId] ?? [];
        return alts.some((alt) => alt.toLowerCase().includes(q));
      })
      .sort((a, b) => {
        // Group in-progress first, then plan_to/paused, then completed, keeping stable recency
        const rank = (s: ShelfEntry['status']) =>
          s === 'in_progress' ? 0 : s === 'plan_to' ? 1 : s === 'paused' ? 2 : s === 'completed' ? 3 : 4;
        const diff = rank(a.status) - rank(b.status);
        if (diff !== 0) return diff;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [activeEntries, statusFilter, favorites, searchQuery, alternativeTitlesMap]);

  const archivedCount = useMemo(
    () => entries.filter((e) => e.status === 'dropped').length,
    [entries]
  );

  const pickEligible = useMemo(
    () => activeEntries.filter((e) => e.status === 'in_progress' || e.status === 'plan_to'),
    [activeEntries]
  );

  const selectedEntry = useMemo(
    () => (selectedId ? entries.find((e) => e.storyId === selectedId) ?? null : null),
    [entries, selectedId]
  );

  // Split books into balanced wooden shelf levels
  const isSmallCollection = visibleEntries.length <= 8;
  const shelfRows = useMemo(() => {
    if (visibleEntries.length === 0) return [];
    const perShelf = isSmallCollection ? 4 : 9;
    const rows: ShelfEntry[][] = [];
    for (let i = 0; i < visibleEntries.length; i += perShelf) {
      rows.push(visibleEntries.slice(i, i + perShelf));
    }
    return rows;
  }, [visibleEntries, isSmallCollection]);

  const handleExport = () => {
    const payload = {
      version: 1 as const,
      exportedAt: new Date().toISOString(),
      entries,
      customLists,
      favorites: Array.from(favorites),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pokayori-shelf-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setOverflowOpen(false);
    showToast({ message: 'Shelf JSON exported.', tone: 'success' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = importShelfJson(text);
      if (!res.ok) {
        setOverflowOpen(false);
        showToast({ message: res.error || 'Could not import shelf JSON.', tone: 'error' });
        return;
      }
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { favorites?: unknown }).favorites)) {
        const nextFavs = replaceFavoriteIds(
          ((parsed as { favorites: unknown[] }).favorites).filter((v): v is string => typeof v === 'string')
        );
        setFavorites(nextFavs);
      }
      showToast({ message: `Imported ${res.count ?? 0} shelf entries.`, tone: 'success' });
    } catch {
      showToast({ message: 'Please choose a valid JSON shelf backup.', tone: 'error' });
    }
    setOverflowOpen(false);
  };

  const getCover = (e: ShelfEntry) => coverOverrides[e.storyId] ?? e.coverImage;

  const nonArchivedTotal = entries.filter((e) => e.status !== 'dropped').length;
  const countLabel = `${nonArchivedTotal} ${nonArchivedTotal === 1 ? 'story' : 'stories'}`;

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Simplified Header */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-baseline gap-3">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            My Shelf
          </h1>
          <span className="text-xs tabular-nums text-muted">{countLabel}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search */}
          <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-initial">
            <Search
              size={14}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your shelf..."
              aria-label="Search your shelf"
              className="h-10 w-full appearance-none rounded-[10px] border border-border bg-[color-mix(in_srgb,var(--surface)_86%,var(--bg))] pl-8 pr-8 text-xs text-ink placeholder:text-muted transition-colors duration-150 focus:border-accent focus:outline-none sm:text-sm"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear shelf search"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-muted transition-colors hover:text-ink"
              >
                <X size={13} aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Compact Format Selector */}
          <Select
            aria-label="Filter shelf by format"
            value={format}
            onValueChange={(val) => setFormat(val as MediaType | 'all')}
            options={FORMAT_FILTER_OPTIONS}
            placeholder="Format"
            size="sm"
            className="h-10"
          />

          {/* Lightweight Tonight's Pick */}
          {pickEligible.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const pick = pickEligible[Math.floor(Math.random() * pickEligible.length)];
                setTonightsPick(pick);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-[10px] border border-border bg-surface px-3 text-xs font-medium text-accent transition-colors hover:border-accent"
            >
              <Shuffle size={13} aria-hidden="true" />
              <span className="hidden sm:inline">Tonight&apos;s Pick</span>
            </button>
          )}

          {/* Subtle Overflow Menu */}
          <div ref={overflowRef} className="relative">
            <button
              type="button"
              onClick={() => setOverflowOpen((v) => !v)}
              aria-label="Shelf options"
              aria-expanded={overflowOpen}
              className="flex h-10 w-10 items-center justify-center rounded-[10px] border border-border bg-surface text-muted transition-colors hover:border-accent hover:text-ink"
            >
              <MoreHorizontal size={16} aria-hidden="true" />
            </button>

            {overflowOpen && (
              <div
                role="menu"
                aria-label="Shelf options menu"
                className="animate-pk-select absolute right-0 top-11 z-40 w-52 rounded-[12px] border border-border bg-elevated p-1.5 text-xs text-ink shadow-[0_16px_44px_rgba(0,0,0,0.48)]"
              >
                <button
                  type="button"
                  onClick={() => {
                    setShowArchived((v) => !v);
                    setOverflowOpen(false);
                  }}
                  className="flex min-h-8 w-full items-center justify-between rounded-[8px] px-2.5 py-1.5 text-left transition-colors hover:bg-surface"
                >
                  <span className="flex items-center gap-2">
                    <Archive size={13} aria-hidden="true" className="text-muted" />
                    {showArchived ? 'Hide archived' : 'Show archived'}
                  </span>
                  {archivedCount > 0 && (
                    <span className="text-[11px] tabular-nums text-muted">{archivedCount}</span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleExport}
                  className="flex min-h-8 w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left transition-colors hover:bg-surface"
                >
                  <Download size={13} aria-hidden="true" className="text-muted" />
                  Export shelf JSON
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex min-h-8 w-full items-center gap-2 rounded-[8px] px-2.5 py-1.5 text-left transition-colors hover:bg-surface"
                >
                  <Upload size={13} aria-hidden="true" className="text-muted" />
                  Import shelf JSON
                </button>
              </div>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>
        </div>
      </header>

      {/* Navigation + Lightweight Collection Organization */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <nav
          aria-label="Shelf categories"
          role="tablist"
          className="relative flex items-center gap-6"
        >
          {TABS.map((t, idx) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabButtonRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`relative pb-2 text-sm font-medium transition-colors duration-150 ${
                  active ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            );
          })}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 h-[2px] rounded-full bg-accent transition-all duration-200 ease-out"
            style={{
              left: `${underline.left}px`,
              width: `${underline.width}px`,
            }}
          />
        </nav>

        {/* Lightweight status filter pills */}
        <div role="group" aria-label="Filter by collection status" className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((sf) => {
            const active = statusFilter === sf.id;
            return (
              <button
                key={sf.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(sf.id)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-accent/15 text-accent'
                    : 'text-muted hover:bg-surface hover:text-ink'
                }`}
              >
                {sf.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Tonight's Pick Banner */}
      {tonightsPick && (
        <section
          aria-label="Tonight's pick"
          className="animate-pk-fade flex flex-wrap items-center justify-between gap-4 rounded-xl border border-accent/35 bg-surface/90 p-3.5 sm:px-5"
        >
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-bg">
              <SafeCoverImage
                src={getCover(tonightsPick)}
                alt={tonightsPick.title}
                mediaType={tonightsPick.mediaType}
                className="h-full w-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-accent">
                Tonight&apos;s Pick
              </p>
              <p className="truncate font-display text-base font-semibold text-ink">
                {tonightsPick.title}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href={`/story/${tonightsPick.storyId}?open=1`}
              className={buttonClasses({ variant: 'primary', size: 'sm' })}
            >
              {isWatchableMedia(tonightsPick.mediaType) ? (
                <Play size={13} fill="currentColor" aria-hidden="true" />
              ) : (
                <BookOpen size={13} aria-hidden="true" />
              )}
              Open
            </Link>
            <button
              type="button"
              onClick={() => setTonightsPick(null)}
              aria-label="Dismiss tonight's pick"
              className="rounded-lg p-1.5 text-muted hover:bg-elevated hover:text-ink"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </section>
      )}

      {/* Floating Wooden Bookshelf (seamless, unboxed) */}
      <section
        aria-label="Personal bookshelf"
        className={`pk-bookshelf-ambient relative py-2 transition-opacity duration-200 sm:py-4 ${
          selectedEntry ? 'opacity-60' : 'opacity-100'
        }`}
      >
        {!mounted ? (
          <div className="px-6 py-16 text-center text-xs text-muted">
            Arranging your bookshelf...
          </div>
        ) : visibleEntries.length === 0 ? (
          <div className="mx-auto max-w-xl px-4 pt-8">
            <div className="pb-8 text-center">
              <h2 className="font-display text-xl font-semibold text-ink">
                {entries.length === 0 ? 'Your shelf is waiting.' : 'No volumes match this view.'}
              </h2>
              <p className="mt-1.5 text-sm text-muted">
                {entries.length === 0
                  ? "Save something you'd love to return to."
                  : 'Try clearing your search or choosing another filter.'}
              </p>
              {entries.length === 0 ? (
                <Link href="/explore" className={`${buttonClasses({ variant: 'primary', size: 'md' })} mt-5`}>
                  Explore
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setTab('all');
                    setFormat('all');
                    setStatusFilter('all');
                  }}
                  className={`${buttonClasses({ variant: 'secondary', size: 'sm' })} mt-4`}
                >
                  Reset filters
                </button>
              )}
            </div>
            <div aria-hidden="true" className="pk-shelf-plank-wrap">
              <div className="pk-shelf-top-plane mx-2 rounded-t-[2px]" />
              <div className="pk-shelf-front-edge rounded-[2px]" />
              <div className="pk-shelf-ledge-shadow pointer-events-none mx-2 h-6 opacity-80" />
            </div>
          </div>
        ) : (
          <div className="space-y-4 sm:space-y-6">
            {shelfRows.map((rowItems, rowIdx) => (
              <ShelfPlankRow
                key={`shelf-row-${rowIdx}`}
                items={rowItems}
                isSmallCollection={isSmallCollection}
                isTinyCollection={visibleEntries.length <= 3}
                isFirstRow={rowIdx === 0}
                selectedId={selectedId}
                favorites={favorites}
                yearMap={yearMap}
                getCover={getCover}
                onSelect={(entry) => setSelectedId(entry.storyId)}
                onToggleFavorite={handleToggleFavorite}
                onUpdateStatus={(storyId, status) => updateStatus(storyId, status)}
                onRemove={(storyId) => removeEntry(storyId)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Centered / Bottom-Sheet Story Preview Modal */}
      {selectedEntry && (
        <BookshelfPreviewModal
          entry={selectedEntry}
          coverUrl={getCover(selectedEntry)}
          year={yearMap[selectedEntry.storyId]}
          synopsis={synopsisMap[selectedEntry.storyId]}
          isFavorite={favorites.has(selectedEntry.storyId)}
          mounted={mounted}
          onClose={() => setSelectedId(null)}
          onToggleFavorite={() => handleToggleFavorite(selectedEntry.storyId)}
          onUpdateStatus={(status) => updateStatus(selectedEntry.storyId, status)}
          onSetRating={(rating) => setRating(selectedEntry.storyId, rating)}
          onResetProgress={() => setProgress(selectedEntry.storyId, 0)}
          onRemove={() => {
            removeEntry(selectedEntry.storyId);
            setSelectedId(null);
          }}
        />
      )}

      {/* Undo Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-[170] flex -translate-x-1/2 items-center gap-3 rounded-xl border border-border bg-elevated px-4 py-2.5 text-xs text-ink shadow-[0_14px_36px_rgba(0,0,0,0.45)] sm:bottom-6"
        >
          <span>{toast}</span>
          {toast.startsWith('Removed') && (
            <button
              type="button"
              onClick={undoRemove}
              className="font-semibold text-accent hover:underline"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            onClick={clearToast}
            aria-label="Dismiss notification"
            className="text-muted hover:text-ink"
          >
            <X size={13} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
