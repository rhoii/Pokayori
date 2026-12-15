'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { RotateCcw, Search } from 'lucide-react';
import { StoryCard } from '@/components/catalog/StoryCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Skeleton';
import { MOOD_META, type MediaType, type MoodTag, type StoryItem, type StoryReleaseStatus } from '@/types/story';
import type { CatalogSort } from '@/lib/catalog/catalog';

const MEDIA_OPTIONS: { value: MediaType | 'all'; label: string }[] = [
  { value: 'all', label: 'All Formats' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'TV Series' },
  { value: 'anime', label: 'Anime' },
  { value: 'manga', label: 'Manga' },
  { value: 'manhwa', label: 'Manhwa' },
];

const SORT_OPTIONS: { value: CatalogSort; label: string }[] = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'rating', label: 'Highest Rated' },
  { value: 'newest', label: 'Newest First' },
  { value: 'title', label: 'Title A–Z' },
];

export function ExploreClient({ initialStories }: { initialStories: StoryItem[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [debouncedQuery, setDebouncedQuery] = useState(searchParams.get('q') ?? '');
  const [media, setMedia] = useState<MediaType | 'all'>(
    (searchParams.get('media') as MediaType | 'all') || 'all'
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
  const routerRef = useRef(router);
  routerRef.current = router;
  const lastSyncedQsRef = useRef<string | null>(null);

  // Debounce search query (300ms)
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  // Sync URL params & fetch catalog with AbortController
  useEffect(() => {
    const params = new URLSearchParams();
    if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
    if (media !== 'all') params.set('media', media);
    if (mood !== 'all') params.set('mood', mood);
    if (sort !== 'recommended') params.set('sort', sort);
    if(status!=='all') params.set('status',status);

    const qs = params.toString();
    if (lastSyncedQsRef.current !== qs) {
      lastSyncedQsRef.current = qs;
      routerRef.current.replace(qs ? `/explore?${qs}` : '/explore', { scroll: false });
    }

    const controller = new AbortController();
    setLoading(true);

    fetch(`/api/catalog${qs ? `?${qs}` : ''}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Catalog error'))))
      .then((data: { items?: StoryItem[] }) => {
        setItems(data.items ?? []);
        setLoading(false);
      })
      .catch((err) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setLoading(false);
      });

    return () => controller.abort();
  }, [debouncedQuery, media, mood, sort,status]);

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
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="font-display text-3xl font-semibold text-ink">Explore Stories</h1>
        <p className="text-sm text-muted">
          Search across Movies, Anime, Manga, and Manhwa simultaneously—curated &amp; live.
        </p>
      </div>

      {/* Filter Bar */}
      <Card className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by title, genre, or keyword..."
              aria-label="Search Pokayori catalog"
              className="w-full rounded-xl border border-border bg-bg py-2.5 pl-10 pr-4 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter by mood"
              value={mood}
              onChange={(e) => setMood(e.target.value as MoodTag | 'all')}
              className="rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-ink focus:border-accent focus:outline-none"
            >
              <option value="all">All Moods</option>
              {(Object.keys(MOOD_META) as MoodTag[]).map((key) => (
                <option key={key} value={key}>
                  {MOOD_META[key].label}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort results"
              value={sort}
              onChange={(e) => setSort(e.target.value as CatalogSort)}
              className="rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-ink focus:border-accent focus:outline-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select aria-label="Filter by release status" value={status} onChange={e=>setStatus(e.target.value as StoryReleaseStatus|'all')} className="rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-ink">
              <option value="all">All statuses</option><option value="ongoing">Ongoing</option><option value="completed">Completed</option><option value="upcoming">Upcoming</option><option value="hiatus">Hiatus</option>
            </select>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </Button>
            )}
          </div>
        </div>

        {/* Medium pills */}
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by format">
          {MEDIA_OPTIONS.map((opt) => {
            const active = media === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={active}
                onClick={() => setMedia(opt.value)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all duration-150 active:scale-95 ${
                  active
                    ? 'border-accent bg-accent text-[#181512]'
                    : 'border-border bg-bg text-muted hover:border-accent/50 hover:text-ink'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-muted">
        <span>
          {loading ? 'Searching your cozy library...' : `Showing ${items.length} stories`}
        </span>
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
      ) : items.length > 0 ? (
        <div className="animate-pk-fade grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
          {items.map((story) => (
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
  );
}
