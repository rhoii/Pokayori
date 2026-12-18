'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, Shuffle, X } from 'lucide-react';
import { pickSurpriseStory } from '@/lib/store/personalization';
import { useDragScroll } from '@/lib/hooks/useDragScroll';
import { StoryCard } from '@/components/catalog/StoryCard';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Card } from '@/components/ui/Card';
import { MOOD_META, type MediaType, type MoodTag, type StoryItem, type StoryReleaseStatus } from '@/types/story';
import type { CatalogSort } from '@/lib/catalog/catalog';

import { TABS, MEDIA_OPTIONS, matchesTab, getTab, type CatalogTab } from './formats';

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

function getMedia(tab: CatalogTab, value: string | null) {
  return MEDIA_OPTIONS.find(opt => opt.value === value && matchesTab(tab, opt.value))?.value ?? 'all';
}

export function ExploreClient({ initialStories }: { initialStories: StoryItem[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [tab, setTab] = useState(() => getTab(searchParams.get('tab')));
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [debouncedQuery, setDebouncedQuery] = useState(searchParams.get('q') ?? '');
  const [media, setMedia] = useState<MediaType | 'all'>(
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

  // Save & restore Explore scroll position when navigating to Story Details
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`pokayori:explore:scroll:${catalogQuery}`);
      if (saved) {
        const y = Number(saved);
        if (Number.isFinite(y) && y > 0) {
          requestAnimationFrame(() => window.scrollTo(0, y));
        }
      }
    } catch {}
    const onScroll = () => {
      try {
        sessionStorage.setItem(`pokayori:explore:scroll:${catalogQuery}`, String(window.scrollY));
      } catch {}
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [catalogQuery]);

  // Initial page load on filter/sort change
  useEffect(() => {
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
        if ((err instanceof Error && err.name === 'AbortError') || reqId !== requestSeqRef.current) return;
        setFetchError('Could not reach the catalog right now. Please try again.');
        setLoading(false);
      });

    return () => controller.abort();
  }, [catalogQuery, retryCount, initialStories]);

  const loadNextPage = React.useCallback(() => {
    if (loading || loadingMore || !hasMore) return;
    const nextPage = page + 1;
    const reqId = requestSeqRef.current;
    setLoadingMore(true);
    setLoadMoreError(null);

    const apiParams = new URLSearchParams(catalogQuery);
    apiParams.set('page', String(nextPage));
    apiParams.set('perPage', '30');

    fetch(`/api/catalog?${apiParams.toString()}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Catalog HTTP ${res.status}`))))
      .then((data: { items?: StoryItem[]; total?: number | null; hasMore?: boolean }) => {
        if (reqId !== requestSeqRef.current) return;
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
      .catch(() => {
        if (reqId !== requestSeqRef.current) return;
        setLoadMoreError('Could not load more titles.');
        setLoadingMore(false);
      });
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

  const formats = MEDIA_OPTIONS.filter((opt) => matchesTab(tab, opt.value));
  const results = React.useMemo(() => {
    const seen = new Set<string>();
    return items.filter((item) => {
      if (!matchesTab(tab, item.mediaType) || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [items, tab]);

  const tabButtonRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [tabIndicator, setTabIndicator] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false,
  });
  const activeTabIndex = Math.max(0, TABS.findIndex((item) => item.id === tab));
  const { rail: filterStripRef, dragging: filterDragging, dragProps: filterDragProps } = useDragScroll();

  const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
  useIsoLayoutEffect(() => {
    const btn = tabButtonRefs.current[activeTabIndex];
    if (!btn) return;
    setTabIndicator({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true });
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
    <div className="space-y-4 sm:space-y-5">
      {/* 1. Balanced Horizontal Header */}
      <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pt-1">
        <div className="flex flex-wrap items-center gap-4 sm:gap-5">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
            Explore
          </h1>
          <span aria-hidden="true" className="hidden h-5 w-px bg-border sm:block" />
          <nav
            role="tablist"
            aria-label="Story type"
            className="relative flex items-center gap-5 sm:gap-6"
          >
            {TABS.map((t, idx) => {
              const isActive = t.id === tab;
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
                    if (t.id === tab) return;
                    setTab(t.id);
                    if (media !== 'all' && !matchesTab(t.id, media)) {
                      setMedia('all');
                    }
                  }}
                  className={`relative pb-1.5 text-xs font-medium transition-colors duration-150 sm:text-sm ${
                    isActive ? 'text-ink' : 'text-muted hover:text-ink'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
            {tabIndicator.ready && (
              <span
                aria-hidden="true"
                style={{
                  transform: `translateX(${tabIndicator.left}px)`,
                  width: `${tabIndicator.width}px`,
                }}
                className="pointer-events-none absolute bottom-0 left-0 h-[2px] rounded-full bg-accent transition-[transform,width] duration-200 ease-out"
              />
            )}
          </nav>
        </div>

        <button
          type="button"
          disabled={loading || !!fetchError || !results.length}
          onClick={() => {
            const story = pickSurpriseStory(results);
            if (story) router.push('/story/' + story.id);
          }}
          className="group inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-accent transition-opacity duration-150 hover:opacity-80 disabled:opacity-40 sm:text-sm"
        >
          <Shuffle
            size={14}
            aria-hidden="true"
            className="transition-transform duration-200 group-hover:rotate-12"
          />
          <span>Surprise me</span>
        </button>
      </header>

      {/* 2. Single Cohesive Discovery Toolbar */}
      <div id="catalog-panel" role="tabpanel" className="space-y-3 sm:space-y-4">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search stories..."
              aria-label="Search Pokayori catalog"
              className="h-10 w-full appearance-none rounded-[10px] border border-border bg-[color-mix(in_srgb,var(--surface)_86%,var(--bg))] pl-9 pr-8 text-sm text-ink placeholder:text-muted transition-colors duration-150 hover:border-accent/60 focus:border-accent focus:outline-none disabled:cursor-not-allowed disabled:opacity-45"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted transition-colors hover:bg-elevated hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            ref={filterStripRef}
            {...filterDragProps}
            className={`no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 lg:shrink-0 lg:overflow-visible lg:pb-0 ${
              filterDragging ? 'cursor-grabbing' : ''
            }`}
          >
            <Select
              aria-label="Format"
              size="sm"
              value={media}
              active={media !== 'all'}
              triggerLabel={
                media === 'all'
                  ? 'Format'
                  : (formats.find((o) => o.value === media)?.label ?? media)
              }
              onValueChange={(v) => setMedia(v as MediaType | 'all')}
              options={formats}
              className="h-10 shrink-0"
            />
            <Select
              aria-label="Status"
              size="sm"
              value={status}
              active={status !== 'all'}
              triggerLabel={
                status === 'all'
                  ? 'Status'
                  : status.charAt(0).toUpperCase() + status.slice(1)
              }
              onValueChange={(v) => setStatus(v as StoryReleaseStatus | 'all')}
              options={[
                { value: 'all', label: 'All Statuses' },
                { value: 'ongoing', label: 'Ongoing' },
                { value: 'completed', label: 'Completed' },
                { value: 'upcoming', label: 'Upcoming' },
                { value: 'hiatus', label: 'Hiatus' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
              className="h-10 shrink-0"
            />
            <Select
              aria-label="Genre"
              size="sm"
              searchable
              value={genre}
              active={genre !== 'all'}
              triggerLabel={genre === 'all' ? 'Genre' : genre}
              onValueChange={setGenre}
              options={GENRE_OPTIONS}
              className="h-10 shrink-0"
            />
            <Select
              aria-label="Release year"
              size="sm"
              searchable
              value={year}
              active={year !== 'all'}
              triggerLabel={year === 'all' ? 'Year' : year}
              onValueChange={setYear}
              options={YEAR_OPTIONS}
              className="h-10 shrink-0"
            />
            <Select
              aria-label="Mood"
              size="sm"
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
              className="h-10 shrink-0"
            />
            <Select
              aria-label="Sort by"
              size="sm"
              value={sort}
              active={sort !== 'recommended'}
              onValueChange={(v) => setSort(v as CatalogSort)}
              options={SORT_OPTIONS}
              className="h-10 shrink-0"
            />
          </div>
        </div>

        {/* 3. Subtle Results Summary + Reset All */}
        <div className="flex items-center justify-between gap-3 text-xs text-muted">
          <span role="status">
            {loading
              ? 'Searching...'
              : fetchError
                ? 'Catalog unavailable'
                : totalCount !== null && totalCount > results.length
                  ? `Showing ${results.length} of ${totalCount.toLocaleString()} stories`
                  : `${results.length} ${results.length === 1 ? 'story' : 'stories'}`}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="font-medium text-accent transition-opacity duration-150 hover:opacity-80"
            >
              Reset all
            </button>
          )}
        </div>

        {/* Results Grid */}
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div key={idx} className="space-y-2.5">
                <div className="aspect-[2/3] w-full animate-pulse rounded-xl bg-surface/70" />
                <div className="h-3.5 w-3/4 rounded bg-surface/70" />
                <div className="h-3 w-1/2 rounded bg-surface/50" />
              </div>
            ))}
          </div>
        ) : fetchError ? (
          <Card className="animate-pk-fade p-10 text-center">
            <h2 className="font-display text-xl font-semibold text-ink">
              Catalog temporarily unavailable
            </h2>
            <p className="mt-2 text-sm text-muted">{fetchError}</p>
            <div className="mt-5 flex justify-center gap-2">
              <Button onClick={() => setRetryCount((n) => n + 1)}>Try again</Button>
              {hasActiveFilters && (
                <Button variant="secondary" onClick={resetFilters}>
                  Reset Filters
                </Button>
              )}
            </div>
          </Card>
        ) : results.length > 0 ? (
          <div className="space-y-6">
            <div className="animate-pk-fade grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
              {results.map((story) => (
                <StoryCard key={story.id} story={story} />
              ))}
            </div>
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
                      Load more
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
          <Card className="animate-pk-fade p-10 text-center">
            <h2 className="font-display text-xl font-semibold text-ink">
              No stories found.
            </h2>
            <p className="mt-2 text-sm text-muted">
              Try another genre or loosen your filters.
            </p>
            <div className="mt-5">
              <Button variant="secondary" onClick={resetFilters}>
                Reset Filters
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
