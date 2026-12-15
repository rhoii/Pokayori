'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Bookmark, Check, Play, Star } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { CatalogDiscovery } from './CatalogDiscovery';
import { StoryCard } from '@/components/catalog/StoryCard';
import { MOOD_META, type MoodTag, type StoryBridge, type StoryItem } from '@/types/story';
import { formatUnitText } from '@/lib/utils/sanitize';
import { useShelf } from '@/lib/store/shelfStore';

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
  const [selectedMood, setSelectedMood] = useState<MoodTag>('rainy-comfort');

  const hero = featuredStories[heroIndex] ?? stories[0];
  const heroEntry = shelfMounted && hero ? getEntry(hero.id) : undefined;

  const activeShelf = shelfMounted
    ? entries.filter((e) => e.status === 'in_progress').slice(0, 5)
    : [];

  const moodStories = stories.filter((s) => s.moods.includes(selectedMood));


  return (
    <div className="space-y-16">
      {/* 1. Full-Bleed Editorial Hero Showcase */}
      {hero && (
        <section
          aria-label="Featured story"
          className="relative left-1/2 -mt-24 w-screen -translate-x-1/2 overflow-hidden bg-surface pt-24"
        >
          {/* Stacked backdrops for flicker-free cinematic crossfade */}
          <div className="absolute inset-0">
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
                  className={`absolute inset-0 h-full w-full object-cover object-center transition-[opacity,transform] duration-500 ease-out will-change-[opacity,transform] ${
                    isCurrent ? 'scale-[1.02] opacity-60' : 'scale-105 opacity-0'
                  }`}
                />
              );
            })}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-[#110f0d] via-[#110f0d]/75 to-[#110f0d]/15"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-bg via-[#110f0d]/25 to-[#110f0d]/45"
            />
          </div>

          <div className="relative mx-auto grid min-h-[28rem] max-w-[1400px] grid-cols-1 items-end gap-8 px-5 pb-12 pt-8 sm:px-8 lg:min-h-[32rem] lg:grid-cols-12 lg:px-10">
            {/* Editorial Copy */}
            <div key={hero.id} className="animate-pk-hero-copy space-y-4 lg:col-span-6">
              <div className="flex flex-wrap items-center gap-2.5 text-xs font-medium tracking-wide text-[#f2ebe1]/80">
                <span className="rounded-md bg-accent px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#110f0d]">
                  {hero.mediaType}
                </span>
                <span>{hero.year ?? 'Classic'}</span>
                <span aria-hidden="true">·</span>
                <span>{formatUnitText(hero.totalUnits, hero.unitLabel)}</span>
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

              <p className="line-clamp-3 max-w-xl text-sm leading-relaxed text-[#f2ebe1]/80 sm:text-base">
                {hero.synopsis}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link href={`/story/${hero.id}`}>
                  <Button size="md">
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    {hero.mediaType === 'manhwa' || hero.mediaType === 'manga' ? 'Read now' : 'Watch now'}
                  </Button>
                </Link>

                <button
                  type="button"
                  onClick={() =>
                    upsertFromStory(hero, heroEntry ? heroEntry.status : 'in_progress')
                  }
                  className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium backdrop-blur-md transition-all duration-150 active:scale-[0.97] ${
                    heroEntry
                      ? 'border-sage/50 bg-sage/20 text-[#f2ebe1]'
                      : 'border-white/20 bg-white/10 text-[#f2ebe1] hover:border-accent hover:bg-white/15'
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
            <div className="lg:col-span-6 lg:flex lg:justify-end">
              <div className="no-scrollbar flex max-w-full items-end gap-2.5 overflow-x-auto p-1">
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
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2. Continue Your Shelf (only shown if user has active stories) */}
      {activeShelf.length > 0 && (
        <section aria-labelledby="continue-shelf-heading" className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-border/60 pb-2.5">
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
                  : null;
              return (
                <Link
                  key={entry.storyId}
                  href={`/story/${entry.storyId}`}
                  className="group flex items-center gap-3.5 rounded-xl border border-border/70 bg-surface/80 p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-elevated"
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
                    <p className="truncate font-display text-sm font-semibold text-ink group-hover:text-accent">
                      {entry.title}
                    </p>
                    <p className="text-[11px] text-muted">
                      {entry.progress}
                      {entry.totalUnits ? ` / ${entry.totalUnits}` : ''} {entry.unitLabel}
                    </p>
                    {pct !== null && (
                      <div className="h-1 w-full overflow-hidden rounded-full bg-bg">
                        <div
                          className="h-full rounded-full bg-accent"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      <CatalogDiscovery stories={stories} />

      {/* 3. Signature Pokayori Section: Screen <-> Page Adaptation Bridges */}
      {bridges.length > 0 && (
        <section aria-labelledby="bridges-heading" className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-border/60 pb-2.5">
            <div>
              <h2
                id="bridges-heading"
                className="font-display text-xl font-semibold tracking-tight text-ink"
              >
                Continue From Screen to Page
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                Finished the anime or film? Jump directly to the exact manga or manhwa chapter.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {bridges.slice(0, 3).map((bridge) => (
              <Link
                key={bridge.id}
                href={`/story/${bridge.fromStory.id}`}
                className="group flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-surface/70 p-4 transition-all duration-200 hover:border-accent/50 hover:bg-elevated"
              >
                <div className="flex items-center gap-2.5">
                  <div className="h-20 w-14 shrink-0 overflow-hidden rounded-md ring-1 ring-white/10">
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
                  <div className="h-20 w-14 shrink-0 overflow-hidden rounded-md ring-1 ring-white/10">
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

      {/* 4. Curated by Mood — Clean Editorial Tabs + Dense Poster Wall */}
      <section aria-labelledby="mood-discovery-heading" className="space-y-5">
        <div className="flex flex-col justify-between gap-3 border-b border-border/60 pb-3 sm:flex-row sm:items-end">
          <div>
            <h2
              id="mood-discovery-heading"
              className="font-display text-xl font-semibold tracking-tight text-ink"
            >
              Curated by Mood
            </h2>
            <p className="mt-0.5 text-xs text-muted">{MOOD_META[selectedMood].description}</p>
          </div>
          <Link
            href={`/explore?mood=${selectedMood}`}
            className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-accent"
          >
            See all <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>

        <div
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
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all duration-150 active:scale-95 ${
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

        <div key={selectedMood} className="animate-pk-fade grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
          {moodStories.slice(0, 12).map((story) => (
            <StoryCard key={story.id} story={story} />
          ))}
        </div>
      </section>

    </div>
  );
}
