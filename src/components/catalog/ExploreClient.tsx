'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowUp, Search, Shuffle, X } from 'lucide-react';
import { isDiscoveryEligible } from '@/lib/catalog/availability';
import {
  classifyDisplayCategory,
  isManhuaStory,
  matchesDisplayCategory,
  type DisplayMediaCategory,
} from '@/lib/catalog/classification';
import { pickSurpriseStory } from '@/lib/store/personalization';
import { useDragScroll } from '@/lib/hooks/useDragScroll';
import { StoryCard } from '@/components/catalog/StoryCard';
import { CategoryFeaturedStory, ExploreFeature } from './ExploreLibrary';
import filterStyles from './ExploreFilters.module.css';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Select } from '@/components/ui/Select';
import { CategoryHeroLoading, FeaturedBooksLoading, PosterGridLoading } from '@/components/ui/LayoutLoading';
import { type MoodTag, type StoryItem, type StoryReleaseStatus } from '@/types/story';
import type { CatalogSort } from '@/lib/catalog/catalog';
import { FORMAT_PAGES, formatPagePath, type FormatPage } from '@/lib/catalog/formatPages';

import { MEDIA_OPTIONS, matchesTab, getTab, type CatalogTab } from './formats';

const MOBILE_FORMAT_LINKS: { id: FormatPage | 'all'; label: string; href: string }[] = [
  { id: 'all', label: 'All', href: '/explore' },
  { id: 'movie', label: 'Movies', href: formatPagePath('movie') },
  { id: 'tv', label: 'TV', href: formatPagePath('tv') },
  { id: 'anime', label: 'Anime', href: formatPagePath('anime') },
  { id: 'donghua', label: 'Donghua', href: formatPagePath('donghua') },
  { id: 'manga', label: 'Manga', href: formatPagePath('manga') },
  { id: 'manhwa', label: 'Manhwa', href: formatPagePath('manhwa') },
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

export function ExploreClient({ initialStories, fixedMedia }: { initialStories: StoryItem[]; fixedMedia?: FormatPage }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fixedCatalogMedia: DisplayMediaCategory | undefined = fixedMedia === 'manhua' ? 'manga' : fixedMedia;

  const [tab, setTab] = useState(() => fixedMedia ? 'all' as CatalogTab : getTab(searchParams.get('tab')));
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [debouncedQuery, setDebouncedQuery] = useState(searchParams.get('q') ?? '');
  const [media, setMedia] = useState<DisplayMediaCategory | 'all'>(
    fixedCatalogMedia ?? getMedia(tab, searchParams.get('media'))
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
  const [loading, setLoading] = useState(!initialStories.length);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [partialResults, setPartialResults] = useState(false);
  const [staleResults, setStaleResults] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const initialQs = searchParams.toString();
  const lastSyncedQsRef = useRef<string | null>(initialQs);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const requestSeqRef = useRef(0);
  const loadedQueryRef = useRef<string | null>(initialStories.length ? '' : null);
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
    const nextTab = fixedMedia ? 'all' : getTab(params.get('tab'));
    setTab(nextTab);
    setMedia(fixedCatalogMedia ?? getMedia(nextTab, params.get('media')));
    setMood((params.get('mood') as MoodTag | 'all') || 'all');
    setStatus((params.get('status') as StoryReleaseStatus | 'all') || 'all');
    setGenre(params.get('genre') ?? 'all');
    setYear(params.get('year') ?? 'all');
    setSort((params.get('sort') as CatalogSort) || 'recommended');
  }, [initialQs, fixedMedia, fixedCatalogMedia]);

  // Debounce search query (420ms) to avoid bursting upstream APIs while typing
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 420);
    return () => clearTimeout(timer);
  }, [query]);

  const catalogQuery = React.useMemo(() => {
    const params = new URLSearchParams();
    if (tab !== 'all') params.set('tab', tab);
    if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
    if ((fixedCatalogMedia ?? media) !== 'all') params.set('media', fixedCatalogMedia ?? media);
    if (mood !== 'all') params.set('mood', mood);
    if (genre !== 'all') params.set('genre', genre);
    if (year !== 'all') params.set('year', year);
    if (sort !== 'recommended') params.set('sort', sort);
    if (status !== 'all') params.set('status', status);

    return params.toString();
  }, [tab, debouncedQuery, media, fixedCatalogMedia, mood, genre, year, sort, status]);

  useEffect(() => {
    const params = new URLSearchParams(catalogQuery);
    if (fixedMedia) params.delete('media');
    const visibleQuery = params.toString();
    if (lastSyncedQsRef.current !== visibleQuery) {
      lastSyncedQsRef.current = visibleQuery;
      const path = fixedMedia ? formatPagePath(fixedMedia) : '/explore';
      window.history.replaceState(null, '', visibleQuery ? path + '?' + visibleQuery : path);
    }
  }, [catalogQuery, fixedMedia]);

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
    setPartialResults(false);
    setStaleResults(false);

    if (!qs && initialStories.length && !retryCount) {
      loadedQueryRef.current = qs;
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
      .then((data: { items?: StoryItem[]; total?: number | null; hasMore?: boolean; partial?: boolean; stale?: boolean }) => {
        if (controller.signal.aborted || reqId !== requestSeqRef.current) return;
        loadedQueryRef.current = qs;
        setItems(Array.from(new Map((data.items ?? []).map((item) => [item.id, item])).values()));
        setTotalCount(typeof data.total === 'number' ? data.total : null);
        setHasMore(Boolean(data.hasMore));
        setPartialResults(Boolean(data.partial));
        setStaleResults(Boolean(data.stale));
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
      .then((data: { items?: StoryItem[]; total?: number | null; hasMore?: boolean; partial?: boolean }) => {
        if (controller.signal.aborted || reqId !== requestSeqRef.current) return;
        const incoming = data.items ?? [];
        setItems((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...incoming.filter((item) => {
            if (seen.has(item.id)) return false;
            seen.add(item.id);
            return true;
          })];
        });
        setPage(nextPage);
        if (typeof data.total === 'number') setTotalCount(data.total);
        setHasMore(Boolean(data.hasMore));
        if (data.partial) setPartialResults(true);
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
      if (fixedMedia === 'manhua' && !isManhuaStory(item)) return false;
      if (fixedMedia === 'manga' && isManhuaStory(item)) return false;
      if (fixedMedia && fixedMedia !== 'manhua' && !matchesDisplayCategory(item, fixedMedia)) return false;
      if (!fixedMedia && media !== 'all' && !matchesDisplayCategory(item, media)) return false;
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [items, tab, media, fixedMedia]);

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

  const { rail: filterStripRef, dragging: filterDragging, dragProps: filterDragProps } = useDragScroll();

  const hasActiveFilters =
    debouncedQuery.trim().length > 0 ||
    (!fixedMedia && tab !== 'all') ||
    (!fixedMedia && media !== 'all') ||
    mood !== 'all' ||
    genre !== 'all' ||
    year !== 'all' ||
    sort !== 'recommended' ||
    status !== 'all';

  const hasRetainedResults = loadedQueryRef.current === catalogQuery && results.length > 0;

  const resetFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    if (!fixedMedia) setTab('all');
    setMedia(fixedCatalogMedia ?? 'all');
    setMood('all');
    setGenre('all');
    setYear('all');
    setSort('recommended');
    setStatus('all');
  };

  const toolbarFiltersActive = media !== 'all' || status !== 'all' || genre !== 'all' || year !== 'all' || mood !== 'all';
  const clearToolbarFilters = () => {
    setTab('all');
    setMedia('all');
    setStatus('all');
    setGenre('all');
    setYear('all');
    setMood('all');
  };

  const sortActions = (
    <div className={`flex shrink-0 items-center gap-2 md:gap-3 ${!fixedMedia ? 'ml-auto' : ''}`}>
              <Select
                aria-label="Sort by"
                compact={!fixedMedia} menuClassName={!fixedMedia ? filterStyles.menu : undefined}
                size="sm"
                variant="ghost"
                value={sort}
                active={sort !== 'recommended'}
                onValueChange={(v) => setSort(v as CatalogSort)}
                options={SORT_OPTIONS}
                className={!fixedMedia ? filterStyles.trigger : "shrink-0 !px-1.5 !text-xs md:!px-2.5 md:!text-sm"}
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
                className="group inline-flex min-h-8 shrink-0 items-center gap-1.5 whitespace-nowrap text-xs font-medium text-accent transition-opacity duration-150 hover:opacity-80 disabled:opacity-40"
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
  );

  const isReadingFormat = fixedMedia === 'manga' || fixedMedia === 'manhwa' || fixedMedia === 'manhua';
  const searchPlaceholder = fixedMedia
    ? `Search ${FORMAT_PAGES[fixedMedia].title.toLowerCase()}...`
    : 'Search stories...';

  const renderSearchControl = (mode: 'surface' | 'dark-hero' | 'reading-hero' = 'surface') => (
    <div className="relative flex min-w-0 flex-1 items-center">
      <Search
        className={`pointer-events-none ml-0.5 h-3 w-3 shrink-0 md:ml-1 md:h-3.5 md:w-3.5 ${
          mode === 'dark-hero'
            ? 'text-[#f3e4d0]/75'
            : mode === 'reading-hero'
              ? 'text-[#f3e4d0]/75 md:text-muted'
              : 'text-muted'
        }`}
        aria-hidden="true"
      />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && fixedMedia) {
            document.getElementById('catalog-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }}
        placeholder={searchPlaceholder}
        aria-label="Search Pokayori catalog"
        className={`h-7 w-full appearance-none border-0 bg-transparent pl-1.5 pr-6 text-xs focus:outline-none disabled:cursor-not-allowed disabled:opacity-45 md:h-9 md:pl-2.5 md:pr-8 md:text-sm ${
          mode === 'dark-hero'
            ? 'text-[#fff6e9] placeholder:text-[#f3e4d0]/70'
            : mode === 'reading-hero'
              ? 'text-[#fff6e9] placeholder:text-[#f3e4d0]/70 md:text-ink md:placeholder:text-muted'
              : 'text-ink placeholder:text-muted'
        }`}
      />
      {query && (
        <button
          type="button"
          onClick={() => setQuery('')}
          aria-label="Clear search"
          className={`absolute right-0.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full transition-colors md:right-1 md:h-6 md:w-6 ${
            mode === 'dark-hero'
              ? 'text-[#f3e4d0]/80 hover:bg-white/15 hover:text-[#fff6e9]'
              : mode === 'reading-hero'
                ? 'text-[#f3e4d0]/80 hover:bg-white/15 hover:text-[#fff6e9] md:text-muted md:hover:bg-elevated md:hover:text-ink'
                : 'text-muted hover:bg-elevated hover:text-ink'
          }`}
        >
          <X className="h-3 w-3 md:h-3.5 md:w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );

  const heroSearchPill = (
    <div
      className={`rounded-full border px-2.5 backdrop-blur-md transition-colors focus-within:border-accent/60 md:px-3.5 ${
        isReadingFormat
          ? 'border-white/20 bg-black/35 md:border-border/80 md:bg-surface/75'
          : 'border-white/20 bg-black/35'
      }`}
    >
      {renderSearchControl(isReadingFormat ? 'reading-hero' : 'dark-hero')}
    </div>
  );

  const showCategoryHero = Boolean(fixedMedia && results.length > 0);
  const showCategoryHeroLoading = Boolean(fixedMedia && !showCategoryHero && loading && !hasRetainedResults);

  const mobileFormatStrip = (
    <nav
      aria-label="Explore formats"
      className="no-scrollbar -mx-[var(--page-gutter)] -mt-1 flex items-center gap-1.5 overflow-x-auto px-[var(--page-gutter)] pb-2.5 md:hidden"
    >
      {MOBILE_FORMAT_LINKS.map((item) => {
        const active = fixedMedia ? fixedMedia === item.id : item.id === 'all';
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex h-8 shrink-0 items-center rounded-full border px-3.5 text-xs font-medium whitespace-nowrap transition-colors ${
              active
                ? 'border-accent/65 bg-accent/15 text-accent'
                : 'border-border-subtle bg-surface/70 text-muted hover:text-ink'
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="space-y-6 md:space-y-7">
      <div>
        {mobileFormatStrip}
        {!showCategoryHero && !showCategoryHeroLoading && <header>
        {fixedMedia ? (
          <div className="flex items-center justify-between gap-3">
            <h1 className="shrink-0 font-display text-xl font-semibold text-ink sm:text-2xl">{FORMAT_PAGES[fixedMedia].title}</h1>
            <div className="min-w-0 flex-1 max-w-[175px] rounded-full border border-border-subtle bg-surface/80 px-2.5 sm:max-w-none sm:flex-none sm:w-72 md:w-80 md:px-3.5">
              {renderSearchControl('surface')}
            </div>
          </div>
        ) : <div className="flex flex-wrap items-center justify-end gap-3">
          <h1 className="sr-only">Explore</h1>
          <div className="w-full rounded-full border border-border-subtle bg-surface/80 px-3.5 sm:w-80">
            {renderSearchControl('surface')}
          </div>
        </div>}
      </header>}

      {showCategoryHeroLoading && fixedMedia && (
        <CategoryHeroLoading
          heading={FORMAT_PAGES[fixedMedia].title}
          headerAction={heroSearchPill}
        />
      )}

      {showCategoryHero && fixedMedia && (
        <CategoryFeaturedStory
          stories={results}
          category={fixedMedia}
          heading={FORMAT_PAGES[fixedMedia].title}
          headerAction={heroSearchPill}
        />
      )}
      </div>

      {!fixedMedia && !hasActiveFilters && !query.trim() && !loading && !fetchError && (
        <ExploreFeature stories={results} />
      )}

      {!fixedMedia && !hasActiveFilters && !query.trim() && loading && !hasRetainedResults && <FeaturedBooksLoading />}
      {!fixedMedia && !hasActiveFilters && !query.trim() && hasRetainedResults && (loading || fetchError) && (
        <ExploreFeature stories={results} />
      )}

      {/* 2. Recessed Catalogue Search & Filter Bar */}
      <div id="catalog-panel" className="space-y-5 md:space-y-6">
        {staleResults && !loading && <p role="status" className="text-sm text-muted">
          Showing cached results while the catalog is temporarily unavailable.{' '}
          <button type="button" className="text-accent underline" onClick={() => setRetryCount(n => n + 1)}>Retry</button>
        </p>}
        {!fixedMedia && partialResults && !loading && (
          <p role="status" className="text-sm text-muted">
            Some formats could not be loaded.{' '}
            <button type="button" className="text-accent underline" onClick={() => setRetryCount((n) => n + 1)}>Retry</button>
          </p>
        )}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2.5 md:gap-x-4">
            <div className="flex w-full min-w-0 items-center gap-x-2 gap-y-2 md:w-auto md:flex-wrap">
              <div
                ref={filterStripRef}
                {...filterDragProps}
                className={`no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5 md:flex-wrap md:overflow-visible md:pb-0 ${
                  filterDragging ? 'cursor-grabbing' : ''
                }`}
              >
                {!fixedMedia && <Select
                  aria-label="Format"
                  size="sm"
                  variant="ghost"
                  value={media}
                  active={media !== 'all'}
                  triggerLabel={media === 'all' ? 'Format' : MEDIA_OPTIONS.find((option) => option.value === media)?.label}
                  onValueChange={(value) => {
                    const selected = MEDIA_OPTIONS.find((option) => option.value === value);
                    if (selected) {
                      setTab('all');
                      setMedia(selected.value);
                    }
                  }}
                  options={MEDIA_OPTIONS}
                  className={filterStyles.trigger}
                  compact menuClassName={filterStyles.menu}
                />}
                <Select
                  aria-label="Genre"
                  size="sm"
                  variant="ghost"
                  searchable
                  value={!fixedMedia && mood !== 'all' ? '__cozy' : genre}
                  active={genre !== 'all' || (!fixedMedia && mood !== 'all')}
                  triggerLabel={!fixedMedia && mood !== 'all' ? 'Cozy' : genre === 'all' ? 'Genre' : genre}
                  onValueChange={(value) => {
                    if (!fixedMedia && value === '__cozy') { setGenre('all'); setMood('rainy-comfort'); }
                    else { setGenre(value); if (!fixedMedia) setMood('all'); }
                  }}
                  options={fixedMedia ? GENRE_OPTIONS : [...GENRE_OPTIONS, { value: '__cozy', label: 'Cozy' }]}
                  className={filterStyles.trigger}
                  compact menuClassName={filterStyles.menu}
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
                  className={filterStyles.trigger}
                  compact menuClassName={filterStyles.menu}
                />

                <Select
                  aria-label="Status"
                  size="sm"
                  variant="ghost"
                  value={status}
                  active={status !== 'all'}
                  triggerLabel={
                    status === 'all'
                      ? fixedMedia === 'anime' || fixedMedia === 'donghua'
                        ? 'Airing status'
                        : fixedMedia === 'manga' || fixedMedia === 'manhwa' || fixedMedia === 'manhua'
                          ? 'Publication status'
                          : 'Status'
                      : (statusOptions.find((o) => o.value === status)?.label ??
                        status.charAt(0).toUpperCase() + status.slice(1))
                  }
                  onValueChange={(v) => setStatus(v as StoryReleaseStatus | 'all')}
                  options={statusOptions}
                  className={filterStyles.trigger}
                  compact menuClassName={filterStyles.menu}
                />
              </div>

              {fixedMedia && hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="rounded-md px-2 py-1 text-xs font-medium text-accent transition-colors hover:bg-surface/60"
                >
                  Reset
                </button>
              )}
              {!fixedMedia && toolbarFiltersActive && (
                <button type="button" onClick={clearToolbarFilters}
                  className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent hover:bg-surface focus-visible:outline-2 focus-visible:outline-accent">
                  Clear filters
                </button>
              )}
            </div>

            <div className="flex w-full items-center justify-between gap-2 border-t border-border-subtle/40 pt-2.5 md:w-auto md:flex-1 md:border-t-0 md:pt-0">
              {(fixedMedia || hasActiveFilters || loading || fetchError) && (
                <span role="status" className="whitespace-nowrap text-xs text-muted tabular-nums md:mr-auto">
                  {loading
                    ? 'Searching...'
                    : fetchError
                      ? 'Catalog unavailable'
                      : totalCount !== null && totalCount > results.length
                        ? (
                          <>
                            <span className="md:hidden">{results.length} / {totalCount.toLocaleString()}</span>
                            <span className="hidden md:inline">Showing {results.length} of {totalCount.toLocaleString()} titles</span>
                          </>
                        )
                        : (
                          <>
                            {results.length} {results.length === 1 ? 'title' : 'titles'}
                            <span className="hidden md:inline"> loaded</span>
                          </>
                        )}
                </span>
              )}

              {sortActions}
            </div>
          </div>
        </div>

        {/* Results Grid */}
        {fetchError && hasRetainedResults && <p role="alert" className="text-sm text-muted">
          Could not refresh the catalog. <button type="button" className="text-accent underline" onClick={() => setRetryCount(n => n + 1)}>Retry</button>
        </p>}
        {loading && !hasRetainedResults ? (
          <div role="status" aria-label="Loading stories"><PosterGridLoading /></div>
        ) : fetchError && !hasRetainedResults ? (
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
          <div className="space-y-8">
            <section aria-label={fixedMedia ? undefined : hasActiveFilters || query.trim() ? 'Results' : 'All stories'} className="space-y-4">
            {!fixedMedia && <h2 className="font-display text-2xl font-semibold text-ink">
              {hasActiveFilters || query.trim() ? 'Results' : 'Browse the collection'}
            </h2>}
            <div className="animate-pk-fade grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 md:gap-x-5 md:gap-y-7 lg:grid-cols-5 xl:grid-cols-6 xl:gap-x-6 xl:gap-y-8">
              {results.map((story) => (
                <StoryCard key={story.id} story={story} enablePreview />
              ))}
            </div>
            </section>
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
        ) : hasMore ? (
          <div className="flex flex-col items-center gap-3 py-4">
            {loadMoreError && <p role="alert" className="text-sm text-muted">{loadMoreError}</p>}
            <Button variant="secondary" onClick={loadNextPage} disabled={loadingMore}>
              {loadingMore ? 'Loading more…' : loadMoreError ? 'Retry loading more' : 'Load more'}
            </Button>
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
