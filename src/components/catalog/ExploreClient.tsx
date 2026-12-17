'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search, Shuffle, SlidersHorizontal, X } from 'lucide-react';
import { pickSurpriseStory } from '@/lib/store/personalization';
import { CatalogTabs } from './CatalogTabs';
import { StoryCard } from '@/components/catalog/StoryCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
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
  { value: 'title', label: 'Title A–Z' },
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
  const [status,setStatus]=useState<StoryReleaseStatus|'all'>((searchParams.get('status') as StoryReleaseStatus|'all')||'all');
  const [sort, setSort] = useState<CatalogSort>(
    (searchParams.get('sort') as CatalogSort) || 'recommended'
  );

  const [items, setItems] = useState<StoryItem[]>(initialStories);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const initialQs = searchParams.toString();
  const lastSyncedQsRef = useRef<string | null>(initialQs);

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
    setSort((params.get('sort') as CatalogSort) || 'recommended');
  }, [initialQs]);

  // Debounce search query (300ms)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const catalogQuery = React.useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
    if (media !== 'all') params.set('media', media);
    if (mood !== 'all') params.set('mood', mood);
    if (sort !== 'recommended') params.set('sort', sort);
    if (status !== 'all') params.set('status', status);

    return params.toString();
  }, [debouncedQuery, media, mood, sort, status]);

  // Tab changes only narrow the current results. Avoid reloading the catalog.
  useEffect(() => {
    const params = new URLSearchParams(catalogQuery);
    if (tab !== 'all') params.set('tab', tab);
    const qs = params.toString();
    if (lastSyncedQsRef.current !== qs) {
      lastSyncedQsRef.current = qs;
      window.history.replaceState(null, '', qs ? '/explore?' + qs : '/explore');
    }
  }, [catalogQuery, tab]);

  useEffect(() => {
    const qs = catalogQuery;
    if (!qs && initialStories.length && !retryCount) {
      setItems(initialStories);
      setLoading(false);
      setFetchError(null);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setFetchError(null);

    fetch(`/api/catalog${qs ? `?${qs}` : ''}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(`Catalog HTTP ${res.status}`))))
      .then((data: { items?: StoryItem[] }) => {
        if (controller.signal.aborted) return;
        setItems(data.items ?? []);
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setFetchError('Could not reach the catalog right now. Please try again.');
        setLoading(false);
      });

    return () => controller.abort();
  }, [catalogQuery, retryCount, initialStories]);

  const [filtersOpen, setFiltersOpen] = useState(false);
  const summary = [
    media !== 'all' && MEDIA_OPTIONS.find(option => option.value === media)?.label,
    mood !== 'all' && MOOD_META[mood]?.label,
    status !== 'all' && status.charAt(0).toUpperCase() + status.slice(1),
    sort !== 'recommended' && SORT_OPTIONS.find(option => option.value === sort)?.label,
  ].filter(Boolean).join(' / ');
  const formats = MEDIA_OPTIONS.filter(opt => matchesTab(tab, opt.value));
  const results = React.useMemo(() => {
    const seen = new Set<string>();
    return items.filter((item) => {
      if (!matchesTab(tab, item.mediaType) || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  }, [items, tab]);
  const hasActiveFilters =
    query.trim().length > 0 || media !== 'all' || mood !== 'all' || sort !== 'recommended' || status!=='all';

  const resetFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setMedia('all');
    setMood('all');
    setSort('recommended');
    setStatus('all');
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="font-display text-3xl font-semibold text-ink">Explore</h1>
        <button type="button" disabled={loading || !!fetchError || !results.length}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-accent disabled:opacity-50"
          onClick={() => {
            const story = pickSurpriseStory(results);
            if (story) router.push('/story/' + story.id);
          }}>
          <Shuffle size={16} aria-hidden="true" /> Surprise Me
        </button>
      </div>

      <CatalogTabs label="Story type" panelId="catalog-panel" tabs={TABS}
        active={TABS.findIndex(item => item.id === tab)}
        onSelect={index => {
          if (TABS[index].id === tab) return;
          setTab(TABS[index].id);
          setMedia('all');
        }} />
      <div id="catalog-panel" role="tabpanel" aria-labelledby={'catalog-panel-' + tab} className="space-y-3 sm:space-y-4">
        <div className="flex items-center gap-3 sm:gap-5">
          <div className="relative min-w-0 flex-1 sm:max-w-lg">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search stories"
              aria-label="Search Pokayori catalog"
              className="min-h-11 w-full appearance-none rounded-xl border border-border bg-surface pl-9 pr-9 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-none sm:text-sm"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-muted transition-colors hover:bg-elevated hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
          <button type="button" aria-expanded={filtersOpen} aria-controls="catalog-filters"
            onClick={() => setFiltersOpen(open => !open)}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink hover:text-accent aria-expanded:text-accent">
            <SlidersHorizontal size={16} aria-hidden="true" /> Filters
          </button>
        </div>

        <div id="catalog-filters" hidden={!filtersOpen}>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 [&>label]:min-w-0 [&>label]:text-xs [&>label]:text-muted [&_select]:mt-1.5 [&_select]:h-10 [&_select]:w-full [&_select]:rounded-lg [&_select]:border [&_select]:border-border [&_select]:bg-surface [&_select]:px-2.5 [&_select]:py-1.5 [&_select]:text-sm [&_select]:leading-none [&_select]:text-ink [&_select]:focus:border-accent [&_select]:focus:outline-none">
            <label>Format
              <select value={media} onChange={e => setMedia(e.target.value as MediaType | 'all')}>
                {formats.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </label>
            <label>Status
              <select value={status} onChange={e => setStatus(e.target.value as StoryReleaseStatus | 'all')}>
                <option value="all">All Statuses</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
                <option value="upcoming">Upcoming</option>
                <option value="hiatus">Hiatus</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
            <label className="col-span-2 sm:col-span-1">Mood
              <select value={mood} onChange={e => setMood(e.target.value as MoodTag | 'all')}>
                <option value="all">All Moods</option>
                {(Object.keys(MOOD_META) as MoodTag[]).map(key => (
                  <option key={key} value={key}>{MOOD_META[key].label}</option>
                ))}
              </select>
            </label>
            <label className="col-span-2 sm:col-span-1">Sort by
              <select value={sort} onChange={e => setSort(e.target.value as CatalogSort)}>
                {SORT_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
              </select>
            </label>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 text-xs text-muted">
          <span role="status">
            {loading ? 'Searching...' : fetchError ? 'Catalog unavailable' : 'Showing ' + results.length + (results.length === 1 ? ' story' : ' stories')}
            {!filtersOpen && summary && <span className="ml-2 text-ink">{summary}</span>}
          </span>
          {hasActiveFilters && (
            <button type="button" className="min-h-11 shrink-0 font-medium text-accent hover:underline" onClick={resetFilters}>
              Clear all
            </button>
          )}
        </div>

        {/* Results Grid */}
        {loading ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, idx) => (
              <div key={idx} className="space-y-2.5">
                <Skeleton className="aspect-[2/3] w-full rounded-xl" />
                <Skeleton className="h-3.5 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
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
          <div className="animate-pk-fade grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
            {results.map((story) => (
              <StoryCard key={story.id} story={story} />
            ))}
          </div>
        ) : (
          <Card className="animate-pk-fade p-10 text-center">
            <h2 className="font-display text-xl font-semibold text-ink">
              No stories matched that exact vibe
            </h2>
            <p className="mt-2 text-sm text-muted">
              Try clearing a filter or searching for another title across movies, anime, manga, or
              manhwa.
            </p>
            <div className="mt-5">
              <Button variant="secondary" onClick={resetFilters}>
                Reset All Filters
              </Button>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
