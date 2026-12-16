'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Bookmark, Check, Clock, Play, Star, X } from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { FormatShelf, TopStories, RecentlyReleased } from './CatalogDiscovery';
import { StoryCard } from '@/components/catalog/StoryCard';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import { MOOD_META, type MoodTag, type StoryBridge, type StoryItem } from '@/types/story';
import { formatUnitText } from '@/lib/utils/sanitize';
import { useShelf } from '@/lib/store/shelfStore';
import {
  buildPersonalizedRecommendations,
  clearViewHistory,
  dismissRecommendation,
  getDismissedIds,
  getViewHistory,
  type HistoryEntry,
} from '@/lib/store/personalization';

const ALL_MOODS: MoodTag[] = [
  'rainy-comfort',
  'late-night-thriller',
  'warm-slice-of-life',
  'slow-burn-cinema',
  'bittersweet-beauty',
  'grand-adventure',
];

export interface HydratedBridge extends StoryBridge {
  fromStory: StoryItem;
  toStory: StoryItem;
}

export function HomeClient({
  stories,
  featuredStories,
  bridges,
}: {
  stories: StoryItem[];
  featuredStories: StoryItem[];
  bridges: HydratedBridge[];
}) {
  const { entries, getEntry, upsertFromStory, mounted: shelfMounted } = useShelf();
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [selectedMood, setSelectedMood] = useState<MoodTag>('rainy-comfort');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
  const heroStripRef = useRef<HTMLDivElement>(null);
  const moodTabsRef = useRef<HTMLDivElement>(null);
  const heroStripEdges = useScrollEdges(heroStripRef, [featuredStories.length]);
  const moodEdges = useScrollEdges(moodTabsRef, [selectedMood]);

  useEffect(() => {
    setHistory(getViewHistory());
    setDismissedIds(getDismissedIds());
  }, []);

  // Auto-rotate featured hero every 8 seconds unless paused or reduced-motion is enabled
  useEffect(() => {
    if (heroPaused || featuredStories.length <= 1) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % featuredStories.length);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [heroPaused, featuredStories.length, heroIndex]);

  const hero = featuredStories[heroIndex] ?? stories[0];
  const heroEntry = shelfMounted && hero ? getEntry(hero.id) : undefined;

  const activeShelf = shelfMounted
    ? entries.filter((e) => e.status === 'in_progress').slice(0, 5)
    : [];

  const personalized = useMemo(() => {
    const excluded = new Set<string>([
      ...dismissedIds,
      ...entries.map((e) => e.storyId),
    ]);
    return buildPersonalizedRecommendations(stories, history, excluded, 6);
  }, [stories, history, dismissedIds, entries]);

  const moodStories = stories.filter((s) => s.moods.includes(selectedMood));


  return (
    <div className="space-y-9 sm:space-y-12">
      {hero && (
        <section
          aria-label="Featured story"
          onMouseEnter={() => setHeroPaused(true)}
          onMouseLeave={() => setHeroPaused(false)}
          onFocusCapture={() => setHeroPaused(true)}
          onBlurCapture={() => setHeroPaused(false)}
          className="relative left-1/2 -mt-24 w-screen -translate-x-1/2 bg-bg pt-24"
        >
          {/* Stacked backdrops for flicker-free cinematic crossfade */}
          <div className="absolute inset-x-0 top-0 -bottom-7 overflow-hidden bg-[#110f0d] [mask-image:linear-gradient(to_bottom,black_70%,transparent_100%)]">
            {(featuredStories.length > 0 ? featuredStories : [hero]).map((item, idx) => {
              const isCurrent = item.id === hero.id;
              const imgSrc = item.bannerImage ?? item.coverImage;
              if (!imgSrc) return null;
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={item.id}
                  src={imgSrc}
                  alt=""
                  aria-hidden="true"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  fetchPriority={idx === 0 ? 'high' : undefined}
                  className={`absolute inset-0 h-full w-full object-cover object-center transition-[opacity,transform] duration-500 ease-out will-change-[opacity,transform] ${
                    isCurrent ? 'scale-[1.02] opacity-80' : 'scale-105 opacity-0'
                  }`}
                />
              );
            })}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#110f0d] via-[#110f0d]/80 to-transparent"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#110f0d] via-[#110f0d]/30 to-[#110f0d]/50"
            />
          </div>

          <div className="relative mx-auto grid min-h-[28rem] max-w-[1400px] grid-cols-1 items-end gap-5 px-5 pb-5 pt-5 sm:gap-8 sm:pb-10 sm:pt-8 sm:px-8 lg:min-h-[28rem] lg:grid-cols-12 lg:px-10">
            {/* Editorial Copy */}
            <div key={hero.id} className="animate-pk-hero-copy space-y-4 lg:col-span-6">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:gap-2.5 sm:text-xs font-medium tracking-wide text-[#f2ebe1]/80">
                <span className="rounded-md bg-accent px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#110f0d]">
                  {hero.mediaType}
                </span>
                <span>{hero.year ?? 'Classic'}</span>
                <span aria-hidden="true">·</span>
                <span>{formatUnitText(hero.totalUnits, hero.unitLabel, hero.status === 'completed' ? undefined : hero.status)}</span>
                {hero.rating !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 text-accent">
                      <Star className="h-3.5 w-3.5 fill-accent text-accent" aria-hidden="true" />
                      {hero.rating.toFixed(1)}
                    </span>
                  </>
                )}
              </div>

              <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight text-[#f2ebe1] sm:text-5xl">
                {hero.title}
              </h1>

              {hero.nativeTitle && (
                <p className="text-sm tracking-wide text-[#f2ebe1]/55">{hero.nativeTitle}</p>
              )}

              <p className="line-clamp-2 sm:line-clamp-3 max-w-xl text-sm leading-relaxed text-[#f2ebe1]/80 sm:text-base">
                {hero.synopsis}
              </p>

              <div className="flex flex-wrap items-center gap-2 pt-2 max-[360px]:[&>*]:px-2">
                <Link href={`/story/${hero.id}?open=1`} className={buttonClasses({ size: 'md' })}>
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  {hero.mediaType === 'manhwa' || hero.mediaType === 'manga' ? 'Read now' : 'Watch now'}
                </Link>

                <button
                  type="button"
                  onClick={() =>
                    upsertFromStory(hero, heroEntry ? heroEntry.status : 'plan_to')
                  }
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium backdrop-blur-md transition-all duration-150 active:scale-[0.97] ${
                    heroEntry
                      ? 'border-sage/60 bg-[#110f0d]/80 text-[#f2ebe1]'
                      : 'border-white/25 bg-[#110f0d]/70 text-[#f2ebe1] hover:border-accent hover:bg-[#110f0d]/90'
                  }`}
                >
                  {heroEntry ? (
                    <>
                      <Check className="h-4 w-4 text-sage" aria-hidden="true" />
                      On My Shelf
                    </>
                  ) : (
                    <>
                      <Bookmark className="h-4 w-4" aria-hidden="true" />
                      Save to Shelf
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Right-side filmstrip selector */}
            <div className="relative min-w-0 lg:col-span-6 lg:flex lg:justify-end">
              <div
                ref={heroStripRef}
                className="no-scrollbar flex max-w-full items-end gap-2.5 overflow-x-auto p-1"
              >
                {featuredStories.map((item, idx) => {
                  const active = idx === heroIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setHeroIndex(idx)}
                      aria-label={`Feature ${item.title}`}
                      aria-pressed={active}
                      className={`group relative shrink-0 overflow-hidden rounded-xl transition-all duration-300 ease-out active:scale-95 ${
                        active
                          ? 'h-32 w-20 ring-2 ring-accent sm:h-36 sm:w-24'
                          : 'h-24 w-16 opacity-65 ring-1 ring-white/15 hover:-translate-y-0.5 hover:opacity-95 sm:h-28 sm:w-20'
                      }`}
                    >
                      <SafeCoverImage
                        src={item.coverImage}
                        alt={item.title}
                        mediaType={item.mediaType}
                        className="h-full w-full"
                      />
                      {active && featuredStories.length > 1 && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-[3px] bg-black/50"
                        >
                          <span
                            key={`progress-${heroIndex}`}
                            data-paused={heroPaused ? 'true' : 'false'}
                            className="animate-pk-hero-progress block h-full w-full bg-accent"
                          />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {heroStripEdges.canScrollRight && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#110f0d] to-transparent lg:hidden"
                />
              )}
            </div>
          </div>
        </section>
      )}

      {activeShelf.length > 0 && (
        <section aria-labelledby="continue-shelf-heading" className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-border pb-2.5">
            <h2
              id="continue-shelf-heading"
              className="font-display text-lg font-semibold tracking-tight text-ink"
            >
              Continue Watching &amp; Reading
            </h2>
            <Link
              href="/shelf"
              className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-accent"
            >
              Full Shelf <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {activeShelf.map((entry) => {
              const liveStory = stories.find((s) => s.id === entry.storyId);
              const coverSrc = liveStory?.coverImage || entry.coverImage;
              const pct =
                entry.totalUnits && entry.totalUnits > 0
                  ? Math.min(100, Math.round((entry.progress / entry.totalUnits) * 100))
                  : entry.progress > 0
                    ? 30
                    : 0;
              return (
                <Link
                  key={entry.storyId}
                  href={`/story/${entry.storyId}?open=1`}
                  className="group flex items-center gap-3.5 rounded-xl border border-border bg-surface p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent hover:bg-elevated"
                >
                  <div className="h-16 w-11 shrink-0 overflow-hidden rounded-md">
                    <SafeCoverImage
                      src={coverSrc}
                      alt={entry.title}
                      mediaType={entry.mediaType}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="line-clamp-2 font-display text-sm font-semibold text-ink group-hover:text-accent">
                      {entry.title}
                    </p>
                    <p className="text-[11px] text-muted">
                      {entry.mediaType === 'manga' || entry.mediaType === 'manhwa' ? 'Reading' : 'Watching'} · {entry.progress}
                      {entry.totalUnits ? ` / ${entry.totalUnits}` : ''} {entry.unitLabel}
                    </p>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-bg">
                      <div
                        className="h-full rounded-full bg-accent transition-[width] duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <RecentlyReleased stories={stories} />

      <FormatShelf stories={stories} />

      <TopStories stories={stories} />

      <section aria-labelledby="mood-discovery-heading" className="space-y-5">
        <div className="space-y-1 border-b border-border pb-3">
          <div className="flex items-baseline justify-between gap-3">
            <h2
              id="mood-discovery-heading"
              className="font-display text-xl font-semibold tracking-tight text-ink"
            >
              Curated by Mood
            </h2>
            <Link
              href={`/explore?mood=${selectedMood}`}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              See all <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
          <p className="text-xs text-muted">{MOOD_META[selectedMood].description}</p>
        </div>

        <div className="relative min-w-0">
          <div
            ref={moodTabsRef}
            role="tablist"
            aria-label="Choose a cozy mood"
            className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1"
          >
            {ALL_MOODS.map((mood) => {
              const active = selectedMood === mood;
              return (
                <button
                  key={mood}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedMood(mood)}
                  className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-medium transition-all duration-150 active:scale-95 ${
                    active
                      ? 'bg-ink text-bg'
                      : 'bg-surface text-muted hover:bg-elevated hover:text-ink'
                  }`}
                >
                  {MOOD_META[mood].label}
                </button>
              );
            })}
          </div>
          {moodEdges.canScrollRight && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-bg to-transparent"
            />
          )}
        </div>

        <div key={selectedMood} className="animate-pk-fade no-scrollbar flex snap-x gap-4 overflow-x-auto py-1 [&>*]:w-[44%] [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-[29%] lg:[&>*]:w-[calc((100%-5rem)/6)]">
          {moodStories.slice(0, 6).map((story) => (
            <StoryCard key={story.id} story={story} />
          ))}
        </div>
      </section>

      {bridges.length > 0 && (
        <section aria-labelledby="bridges-heading" className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-border pb-2.5">
            <div>
              <h2
                id="bridges-heading"
                className="font-display text-xl font-semibold tracking-tight text-ink"
              >
                From Screen to Page
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Finished the anime or film? Jump directly to the exact manga or manhwa chapter.
              </p>
            </div>
          </div>

          <div className="no-scrollbar flex snap-x gap-4 overflow-x-auto py-1 [&>*]:w-[90%] [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-[48%] lg:[&>*]:w-[calc((100%-2rem)/3)]">
            {bridges.slice(0, 3).map((bridge) => (
              <Link
                key={bridge.id}
                href={`/story/${bridge.fromStory.id}`}
                className="group flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3 xl:p-4 transition-colors duration-200 hover:border-accent/50 hover:bg-elevated"
              >
                <div className="flex items-center gap-1 xl:gap-2.5">
                  <div className="h-16 w-11 xl:h-20 xl:w-14 shrink-0 overflow-hidden rounded-md ring-1 ring-white/10">
                    <SafeCoverImage
                      src={bridge.fromStory.coverImage}
                      alt={bridge.fromStory.title}
                      mediaType={bridge.fromStory.mediaType}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="flex flex-col items-center text-accent">
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="h-16 w-11 xl:h-20 xl:w-14 shrink-0 overflow-hidden rounded-md ring-1 ring-white/10">
                    <SafeCoverImage
                      src={bridge.toStory.coverImage}
                      alt={bridge.toStory.title}
                      mediaType={bridge.toStory.mediaType}
                      className="h-full w-full"
                    />
                  </div>
                </div>

                <div className="min-w-0 flex-1 pl-1">
                  <p className="truncate font-display text-sm font-semibold text-ink group-hover:text-accent">
                    {bridge.fromStory.title}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-accent">
                    {bridge.toCheckpoint}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-muted">
                    {bridge.fromCheckpoint}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {personalized.seed && personalized.items.length > 0 && (
        <section aria-labelledby="because-you-heading" className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-border pb-2.5">
            <div>
              <h2
                id="because-you-heading"
                className="font-display text-xl font-semibold tracking-tight text-ink"
              >
                Because You{' '}
                {personalized.seed.mediaType === 'manga' || personalized.seed.mediaType === 'manhwa'
                  ? 'Read'
                  : 'Watched'}{' '}
                <span className="text-accent">{personalized.seed.title}</span>
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Matched by atmosphere and genre from your recent history.
              </p>
            </div>
          </div>
          <div className="no-scrollbar flex snap-x gap-4 overflow-x-auto py-1 [&>*]:w-[44%] [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-[29%] lg:[&>*]:w-[calc((100%-5rem)/6)]">
            {personalized.items.map((story) => (
              <div key={story.id} className="group/rec relative">
                <StoryCard story={story} />
                <button
                  type="button"
                  aria-label={`Dismiss ${story.title}`}
                  title="Dismiss recommendation"
                  onClick={() => setDismissedIds(dismissRecommendation(story.id))}
                  className="absolute left-2 top-2 z-10 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-[#f2ebe1] opacity-0 backdrop-blur-sm transition-all duration-150 hover:bg-rose hover:text-white focus:opacity-100 group-hover/rec:opacity-100 active:scale-90"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {history.length > 0 && (
        <details className="space-y-3">
          <summary className="cursor-pointer text-sm text-muted">View recent history</summary>
          <div className="flex items-center justify-between border-b border-border pb-2">
            <h2
              id="recently-viewed-heading"
              className="inline-flex items-center gap-2 font-display text-lg font-semibold tracking-tight text-ink"
            >
              <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
              Recently Viewed
            </h2>
            <button
              type="button"
              onClick={() => {
                clearViewHistory();
                setHistory([]);
              }}
              className="text-xs font-medium text-muted transition-colors hover:text-accent"
            >
              Clear history
            </button>
          </div>
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-2">
            {history.slice(0, 10).map((item) => {
              const live = stories.find((s) => s.id === item.storyId);
              const cover = live?.coverImage || item.coverImage;
              return (
                <Link
                  key={item.storyId}
                  href={`/story/${item.storyId}`}
                  className="group flex w-52 shrink-0 items-center gap-3 rounded-xl border border-border bg-surface p-2.5 transition-all duration-150 hover:-translate-y-0.5 hover:border-accent/60 hover:bg-elevated"
                >
                  <div className="h-14 w-10 shrink-0 overflow-hidden rounded-md bg-bg">
                    <SafeCoverImage
                      src={cover}
                      alt={item.title}
                      mediaType={item.mediaType}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-xs font-semibold text-ink group-hover:text-accent">
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-[11px] capitalize text-muted">
                      {item.mediaType}
                      {item.year ? ` · ${item.year}` : ''}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </details>
      )}


      <div className="flex justify-center">
        <Link href="/explore" className={buttonClasses({ size: 'md' })}>
          Explore all stories <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
