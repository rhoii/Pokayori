'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowUp, Search, Shuffle, X } from 'lucide-react';
import { isDiscoveryEligible } from '@/lib/catalog/availability';
import {
  classifyDisplayCategory,
  matchesDisplayCategory,
  type DisplayMediaCategory,
} from '@/lib/catalog/classification';
import { pickSurpriseStory } from '@/lib/store/personalization';
import { useDragScroll } from '@/lib/hooks/useDragScroll';
import { EditorialSpread } from '@/components/catalog/EditorialSpread';
import { StoryCard } from '@/components/catalog/StoryCard';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select } from '@/components/ui/Select';
import { MOOD_META, type MoodTag, type StoryItem, type StoryReleaseStatus } from '@/types/story';
import type { CatalogSort } from '@/lib/catalog/catalog';

import { MEDIA_OPTIONS, matchesTab, getTab, type CatalogTab } from './formats';

const MEDIA_NAV_TABS: { id: DisplayMediaCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'movie', label: 'Movies' },
  { id: 'tv', label: 'TV' },
  { id: 'anime', label: 'Anime' },
  { id: 'donghua', label: 'Donghua' },
  { id: 'manga', label: 'Manga' },
  { id: 'manhwa', label: 'Manhwa' },
];

const SORT_OPTIONS: { value: CatalogSort; label: string }[] = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'popular_day', label: 'Popular Today' },
  { value: 'popular_week', label: 'Popular This Week' },
  { value: 'popular_month', label: 'Popular This Month' },
  { value: 'rating', label: 'Highest Rated' },
  { value: 'newest', label: 'Newest First' },
  { value: 'recently_updated', label: 'Recently Updated' },
  { value: 'title', label: 'Title A–Z' },
];

const GENRE_OPTIONS = [
  { value: 'all', label: 'All Genres' },
  ...[
    'Action',
    'Adventure',
    'Comedy',
    'Crime',
    'Drama',
    'Fantasy',
    'Horror',
    'Mystery',
    'Romance',
    'Sci-Fi',
    'Slice of Life',
    'Sports',
    'Supernatural',
    'Thriller',
  ].map((g) => ({ value: g, label: g })),
];

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = [
  { value: 'all', label: 'All Years' },
  ...Array.from({ length: CURRENT_YEAR - 1979 }, (_, i) => {
    const y = String(CURRENT_YEAR + 1 - i);
    return { value: y, label: y };
  }),
];

function getMedia(tab: CatalogTab, value: string | null): DisplayMediaCategory | 'all' {
  return MEDIA_OPTIONS.find((opt) => opt.value === value && matchesTab(tab, opt.value))?.value ?? 'all';
}

function getStatusOptions(
  tab: CatalogTab,
  media: DisplayMediaCategory | 'all'
): { value: StoryReleaseStatus | 'all'; label: string }[] {
  if (media === 'movie') {
    return [
      { value: 'all', label: 'All Statuses' },
      { value: 'completed', label: 'Released' },
      { value: 'upcoming', label: 'Upcoming' },
    ];
  }
  if (media === 'tv' || media === 'anime' || media === 'donghua' || tab === 'watch') {
    return [
      { value: 'all', label: 'All Statuses' },
      { value: 'ongoing', label: 'Ongoing' },
      { value: 'completed', label: 'Completed' },
      { value: 'upcoming', label: 'Upcoming' },
      { value: 'cancelled', label: 'Cancelled' },
    ];
  }
  return [
    { value: 'all', label: 'All Statuses' },
    { value: 'ongoing', label: 'Ongoing' },
    { value: 'completed', label: 'Completed' },
    { value: 'hiatus', label: 'Hiatus' },
    { value: 'upcoming', label: 'Upcoming' },
    { value: 'cancelled', label: 'Cancelled' },
  ];
}

export function ExploreClient({ initialStories }: { initialStories: StoryItem[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [tab, setTab] = useState(() => getTab(searchParams.get('tab')));
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [debouncedQuery, setDebouncedQuery] = useState(searchParams.get('q') ?? '');
  const [media, setMedia] = useState<DisplayMediaCategory | 'all'>(
    getMedia(tab, searchParams.get('media'))
  );
  const [mood, setMood] = useState<MoodTag | 'all'>(
    (searchParams.get('mood') as MoodTag | 'all') || 'all'
  );
  const [status, setStatus] = useState<StoryReleaseStatus | 'all'>(
    (searchParams.get('status') as StoryReleaseStatus | 'all') || 'all'
  );
  const [genre, setGenre] = useState<string>(searchParams.get('genre') ?? 'all');
  const [year, setYear] = useState<string>(searchParams.get('year') ?? 'all');
  const [sort, setSort] = useState<CatalogSort>(
    (searchParams.get('sort') as CatalogSort) || 'recommended'
  );

  const [items, setItems] = useState<StoryItem[]>(initialStories);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const initialQs = searchParams.toString();
  const lastSyncedQsRef = useRef<string | null>(initialQs);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const requestSeqRef = useRef(0);
  const loadMoreAbortRef = useRef<AbortController | null>(null);
  const restoredScrollKeyRef = useRef<string | null>(null);
  const recentSurpriseIdsRef = useRef<Set<string>>(new Set());
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [shuffling, setShuffling] = useState(false);

  // Sync state when browser back/forward or external link changes searchParams
  useEffect(() => {
    const nextQs = initialQs;
    const params = new URLSearchParams(nextQs);
    if (nextQs === lastSyncedQsRef.current) return;
    lastSyncedQsRef.current = nextQs;
    const nextQ = params.get('q') ?? '';
    setQuery(nextQ);
    setDebouncedQuery(nextQ);
    const nextTab = getTab(params.get('tab'));
    setTab(nextTab);
    setMedia(getMedia(nextTab, params.get('media')));
    setMood((params.get('mood') as MoodTag | 'all') || 'all');
    setStatus((params.get('status') as StoryReleaseStatus | 'all') || 'all');
    setGenre(params.get('genre') ?? 'all');
    setYear(params.get('year') ?? 'all');
    setSort((params.get('sort') as CatalogSort) || 'recommended');
  }, [initialQs]);

  // Debounce search query (300ms)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const catalogQuery = React.useMemo(() => {
    const params = new URLSearchParams();
    if (tab !== 'all') params.set('tab', tab);
    if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
    if (media !== 'all') params.set('media', media);
    if (mood !== 'all') params.set('mood', mood);
    if (genre !== 'all') params.set('genre', genre);
    if (year !== 'all') params.set('year', year);
    if (sort !== 'recommended') params.set('sort', sort);
    if (status !== 'all') params.set('status', status);

    return params.toString();
  }, [tab, debouncedQuery, media, mood, genre, year, sort, status]);

  useEffect(() => {
    if (lastSyncedQsRef.current !== catalogQuery) {
      lastSyncedQsRef.current = catalogQuery;
      window.history.replaceState(null, '', catalogQuery ? '/explore?' + catalogQuery : '/explore');
    }
  }, [catalogQuery]);

  // Save Explore scroll position and track back-to-top visibility
  useEffect(() => {
    setShowBackToTop(window.scrollY > 700);
    const onScroll = () => {
      const y = window.scrollY;
      setShowBackToTop(y > 700);
      if (restoredScrollKeyRef.current !== catalogQuery) return;
      try {
        sessionStorage.setItem(`pokayori:explore:scroll:${catalogQuery}`, String(y));
      } catch {}
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [catalogQuery]);

  // Initial page load on filter/sort change
  useEffect(() => {
    loadMoreAbortRef.current?.abort();
    loadMoreAbortRef.current = null;
    setLoadingMore(false);

    const qs = catalogQuery;
    const reqId = ++requestSeqRef.current;
    setPage(1);
    setLoadMoreError(null);

    if (!qs && initialStories.length && !retryCount) {
      setItems(initialStories);
      setTotalCount(null);
      setHasMore(true);
      setLoading(false);
      setFetchError(null);
      return;
    }
    const controller = new AbortController();
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 15000);
    setLoading(true);
    setFetchError(null);

    const apiParams = new URLSearchParams(qs);
    apiParams.set('page', '1');
    apiParams.set('perPage', '30');

    fetch(`/api/catalog?${apiParams.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Catalog HTTP ${res.status}`))))
      .then((data: { items?: StoryItem[]; total?: number | null; hasMore?: boolean }) => {
        if (controller.signal.aborted || reqId !== requestSeqRef.current) return;
        setItems(data.items ?? []);
        setTotalCount(typeof data.total === 'number' ? data.total : null);
        setHasMore(Boolean(data.hasMore));
        setLoading(false);
      })
      .catch((err) => {
        if ((!timedOut && err instanceof Error && err.name === 'AbortError') || reqId !== requestSeqRef.current) return;
        setFetchError('Could not reach the catalog right now. Please try again.');
        setLoading(false);
      }).finally(() => window.clearTimeout(timeout));

    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [catalogQuery, retryCount, initialStories]);

  const loadNextPage = React.useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    const nextPage = page + 1;
    const reqId = requestSeqRef.current;
    setLoadingMore(true);
    setLoadMoreError(null);

    loadMoreAbortRef.current?.abort();
    const controller = new AbortController();
    loadMoreAbortRef.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort(); }, 15000);

    const apiParams = new URLSearchParams(catalogQuery);
    apiParams.set('page', String(nextPage));
    apiParams.set('perPage', '30');

    fetch(`/api/catalog?${apiParams.toString()}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Catalog HTTP ${res.status}`))))
      .then((data: { items?: StoryItem[]; total?: number | null; hasMore?: boolean }) => {
        if (controller.signal.aborted || reqId !== requestSeqRef.current) return;
        const incoming = data.items ?? [];
        setItems((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...incoming.filter((item) => !seen.has(item.id))];
        });
        setPage(nextPage);
        if (typeof data.total === 'number') setTotalCount(data.total);
        setHasMore(Boolean(data.hasMore) && incoming.length > 0);
        setLoadingMore(false);
      })
      .catch((err) => {
        if ((!timedOut && err instanceof Error && err.name === 'AbortError') || reqId !== requestSeqRef.current) return;
        setLoadMoreError('Could not load more titles.');
        setLoadingMore(false);
      }).finally(() => window.clearTimeout(timeout));
  }, [catalogQuery, hasMore, loading, loadingMore, page]);

  // Automatic infinite scroll near bottom
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === 'undefined' || !hasMore || loading || loadingMore || loadMoreError) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          loadNextPage();
        }
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, loadMoreError, loadNextPage]);

  const statusOptions = useMemo(() => getStatusOptions(tab, media), [tab, media]);

  // Keep status valid for the selected tab/format
  useEffect(() => {
    if (status !== 'all' && !statusOptions.some((opt) => opt.value === status)) {
      setStatus('all');
    }
  }, [status, statusOptions]);

  const results = useMemo(() => {
    const seen = new Set<string>();
    return items.filter((item) => {
      const displayCat = classifyDisplayCategory(item);
      if (!matchesTab(tab, displayCat)) return false;
      if (media !== 'all' && !matchesDisplayCategory(item, media)) return false;
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [items, tab, media]);

  const useEditorialSpreads =
    !debouncedQuery.trim() &&
    (sort === 'recommended' ||
      sort === 'popular_day' ||
      sort === 'popular_week' ||
      sort === 'popular_month');

  const editorialChunks = useMemo(() => {
    if (!useEditorialSpreads) return [];
    const chunks: StoryItem[][] = [];
    for (let i = 0; i < results.length; i += 7) {
      chunks.push(results.slice(i, i + 7));
    }
    return chunks;
  }, [results, useEditorialSpreads]);

  // Restore scroll position once results have rendered for the active query
  useEffect(() => {
    if (loading || results.length === 0) return;
    if (restoredScrollKeyRef.current === catalogQuery) return;
    restoredScrollKeyRef.current = catalogQuery;
    try {
      const saved = sessionStorage.getItem(`pokayori:explore:scroll:${catalogQuery}`);
      if (saved) {
        const y = Number(saved);
        if (Number.isFinite(y) && y > 0) {
          requestAnimationFrame(() => window.scrollTo(0, y));
        }
      }
    } catch {}
  }, [catalogQuery, loading, results.length]);

  const tabButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [bookmarkPos, setBookmarkPos] = useState<{ x: number; ready: boolean }>({
    x: 0,
    ready: false,
  });
  const activeNavId: DisplayMediaCategory | 'all' | null =
    tab !== 'all' && media === 'all' ? null : media;
  const activeTabIndex = MEDIA_NAV_TABS.findIndex((item) => item.id === activeNavId);
  const { rail: filterStripRef, dragging: filterDragging, dragProps: filterDragProps } = useDragScroll();

  const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
  useIsoLayoutEffect(() => {
    const syncBookmark = () => {
      if (activeTabIndex < 0) {
        setBookmarkPos((prev) => (prev.ready ? { ...prev, ready: false } : prev));
        return;
      }
      const btn = tabButtonRefs.current[activeTabIndex];
      if (!btn) return;
      setBookmarkPos({
        x: btn.offsetLeft + btn.offsetWidth - 12,
        ready: true,
      });
    };
    syncBookmark();
    window.addEventListener('resize', syncBookmark);
    return () => window.removeEventListener('resize', syncBookmark);
  }, [activeTabIndex]);

  const hasActiveFilters =
    debouncedQuery.trim().length > 0 ||
    media !== 'all' ||
    mood !== 'all' ||
    genre !== 'all' ||
    year !== 'all' ||
    sort !== 'recommended' ||
    status !== 'all';

  const resetFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setMedia('all');
    setMood('all');
    setGenre('all');
    setYear('all');
    setSort('recommended');
    setStatus('all');
  };

  return (
    <div className="space-y-4">
      {/* 1. Screen-reader heading + Physical Bookmark Catalogue Index */}
      <header>
        <h1 className="sr-only">Explore</h1>

        <nav
          role="tablist"
          aria-label="Media format"
          className="no-scrollbar relative flex items-center gap-3 overflow-x-auto sm:gap-5"
        >
          {MEDIA_NAV_TABS.map((t, idx) => {
            const isActive = t.id === activeNavId;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabButtonRefs.current[idx] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls="catalog-panel"
                onClick={() => {
                  if (t.id === media && tab === 'all') return;
                  setTab('all');
                  setMedia(t.id);
                }}
                className={`relative shrink-0 pr-[18px] font-sans text-[15px] font-medium tracking-[-0.01em] transition-colors duration-200 sm:text-base ${
                  isActive ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                {t.label}
              </button>
            );
          })}
          {bookmarkPos.ready && (
            <span
              aria-hidden="true"
              style={{
                transform: `translate3d(${bookmarkPos.x}px, -50%, 0)`,
                clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 70%, 0 100%)',
              }}
              className="pointer-events-none absolute top-1/2 left-0 h-3 w-[10px] bg-accent shadow-[0_2px_5px_rgba(0,0,0,0.3)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
            />
          )}
        </nav>
      </header>

      {/* 2. Recessed Catalogue Search & Filter Bar */}
      <div id="catalog-panel" role="tabpanel" className="space-y-5">
        <div className="space-y-3">
          <div className="flex flex-col gap-1.5 rounded-xl border border-border-subtle bg-[color-mix(in_srgb,var(--surface)_76%,var(--bg))] px-3 py-1.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] lg:flex-row lg:items-center lg:gap-4">
            <div className="relative flex min-w-0 items-center lg:w-[46%] lg:flex-none">
              <Search
                className="pointer-events-none ml-1 h-3.5 w-3.5 shrink-0 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search stories..."
                aria-label="Search Pokayori catalog"
                className="h-9 w-full appearance-none border-0 bg-transparent pl-2.5 pr-8 text-sm text-ink placeholder:text-muted focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute right-1 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <div
              ref={filterStripRef}
              {...filterDragProps}
              className={`no-scrollbar flex items-center gap-1 overflow-x-auto lg:flex-1 lg:justify-end lg:gap-2 lg:overflow-visible ${
                filterDragging ? 'cursor-grabbing' : ''
              }`}
            >
              <Select
                aria-label="Status"
                size="sm"
                variant="ghost"
                value={status}
                active={status !== 'all'}
                triggerLabel={
                  status === 'all'
                    ? 'Status'
                    : (statusOptions.find((o) => o.value === status)?.label ??
                      status.charAt(0).toUpperCase() + status.slice(1))
                }
                onValueChange={(v) => setStatus(v as StoryReleaseStatus | 'all')}
                options={statusOptions}
                className="shrink-0"
              />
              <Select
                aria-label="Genre"
                size="sm"
                variant="ghost"
                searchable
                value={genre}
                active={genre !== 'all'}
                triggerLabel={genre === 'all' ? 'Genre' : genre}
                onValueChange={setGenre}
                options={GENRE_OPTIONS}
                className="shrink-0"
              />
              <Select
                aria-label="Release year"
                size="sm"
                variant="ghost"
                searchable
                value={year}
                active={year !== 'all'}
                triggerLabel={year === 'all' ? 'Year' : year}
                onValueChange={setYear}
                options={YEAR_OPTIONS}
                className="shrink-0"
              />
              <Select
                aria-label="Mood"
                size="sm"
                variant="ghost"
                value={mood}
                active={mood !== 'all'}
                triggerLabel={
                  mood === 'all' ? 'Mood' : (MOOD_META[mood]?.shortLabel ?? mood)
                }
                onValueChange={(v) => setMood(v as MoodTag | 'all')}
                options={[
                  { value: 'all', label: 'All Moods' },
                  ...(Object.keys(MOOD_META) as MoodTag[]).map((key) => ({
                    value: key,
                    label: MOOD_META[key].shortLabel,
                  })),
                ]}
                className="shrink-0"
              />
            </div>
          </div>

          {/* 3. Quiet Secondary Row: Results on left, Sort + Surprise me on right */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-0.5 text-xs text-muted">
            <div className="flex items-center gap-3">
              <span role="status" className="tabular-nums">
                {loading
                  ? 'Searching...'
                  : fetchError
                    ? 'Catalog unavailable'
                    : totalCount !== null && totalCount > results.length
                      ? `Showing ${results.length} of ${totalCount.toLocaleString()} titles`
                      : `${results.length} ${results.length === 1 ? 'title' : 'titles'} loaded`}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="font-medium text-accent transition-opacity duration-150 hover:opacity-80"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <Select
                aria-label="Sort by"
                size="sm"
                variant="ghost"
                value={sort}
                active={sort !== 'recommended'}
                onValueChange={(v) => setSort(v as CatalogSort)}
                options={SORT_OPTIONS}
                className="shrink-0"
              />
              <button
                type="button"
                disabled={loading || !!fetchError || !results.length}
                onClick={() => {
                  const eligible = results.filter((item) => isDiscoveryEligible(item));
                  const pool = eligible.length ? eligible : results;
                  const picked = pickSurpriseStory(pool, recentSurpriseIdsRef.current);
                  if (!picked) return;
                  recentSurpriseIdsRef.current.add(picked.id);
                  if (recentSurpriseIdsRef.current.size >= pool.length) {
                    recentSurpriseIdsRef.current.clear();
                    recentSurpriseIdsRef.current.add(picked.id);
                  }
                  setShuffling(true);
                  window.setTimeout(() => setShuffling(false), 320);
                  router.push(storyPath(picked));
                }}
                className="group inline-flex min-h-8 items-center gap-1.5 text-xs font-medium text-accent transition-opacity duration-150 hover:opacity-80 disabled:opacity-40"
              >
                <Shuffle
                  size={13}
                  aria-hidden="true"
                  className={`transition-transform duration-300 ${
                    shuffling ? 'rotate-180' : 'group-hover:rotate-12'
                  }`}
                />
                <span>Surprise me</span>
              </button>
            </div>
          </div>
        </div>

        {/* Results Grid */}
        {loading ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 lg:gap-x-5 lg:gap-y-7">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div key={idx} className="space-y-2.5">
                <div className="aspect-[2/3] w-full rounded-lg bg-surface/75" />
                <div className="h-3.5 w-3/4 rounded bg-surface/75" />
                <div className="h-3 w-1/2 rounded bg-surface/50" />
              </div>
            ))}
          </div>
        ) : fetchError ? (
          <EmptyState
            title="Catalog temporarily unavailable"
            description={fetchError}
            action={
              <>
                <Button onClick={() => setRetryCount((n) => n + 1)}>Try again</Button>
                {hasActiveFilters && (
                  <Button variant="secondary" onClick={resetFilters}>
                    Reset filters
                  </Button>
                )}
              </>
            }
          />
        ) : results.length > 0 ? (
          <div className="space-y-10">
            {useEditorialSpreads ? (
              <div className="animate-pk-fade space-y-12 sm:space-y-16">
                {editorialChunks.map((chunk, idx) =>
                  chunk.length >= 4 ? (
                    <EditorialSpread
                      key={`spread-${chunk[0].id}`}
                      lead={chunk[0]}
                      supporting={chunk.slice(1)}
                      reverse={idx % 2 === 1}
                    />
                  ) : (
                    <div
                      key={`tail-${chunk[0].id}`}
                      className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 lg:gap-x-5 lg:gap-y-7"
                    >
                      {chunk.map((story) => (
                        <StoryCard key={story.id} story={story} enablePreview />
                      ))}
                    </div>
                  )
                )}
              </div>
            ) : (
              <div className="animate-pk-fade grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 lg:gap-x-5 lg:gap-y-7">
                {results.map((story) => (
                  <StoryCard key={story.id} story={story} enablePreview />
                ))}
              </div>
            )}
            {(hasMore || loadingMore || loadMoreError) && (
              <div ref={sentinelRef} className="flex flex-col items-center gap-3 py-4">
                {loadingMore ? (
                  <p role="status" className="text-xs text-muted">
                    Loading more titles…
                  </p>
                ) : loadMoreError ? (
                  <div className="flex flex-col items-center gap-2">
                    <p className="text-xs text-muted">{loadMoreError}</p>
                    <Button variant="secondary" onClick={loadNextPage}>
                      Retry
                    </Button>
                  </div>
                ) : (
                  <Button variant="secondary" onClick={loadNextPage}>
                    Load more
                  </Button>
                )}
              </div>
            )}
          </div>
        ) : (
          <EmptyState
            title="No results found."
            description="Try changing your filters."
            action={
              <Button variant="secondary" onClick={resetFilters}>
                Reset filters
              </Button>
            }
          />
        )}
      </div>

      {showBackToTop && (
        <button
          type="button"
          aria-label="Back to top"
          onClick={() => {
            const reduced =
              typeof window !== 'undefined' &&
              window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
            window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
          }}
          className="pk-touch-target fixed bottom-24 right-5 z-30 inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-elevated text-ink shadow-md transition-colors hover:border-accent hover:text-accent sm:right-8 md:bottom-8"
        >
          <ArrowUp size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
