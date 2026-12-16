'use client';

import React, { useEffect, useState } from 'react';

import { ChapterReader } from '@/components/reader/ChapterReader';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ExternalLink as ExternalLinkIcon,
  Heart,
  Minus,
  Plus,
  Play,
  Star,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { Button, buttonClasses } from '@/components/ui/Button';
import { MediaTypeBadge } from '@/components/ui/MediaTypeBadge';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { Rail } from '@/components/catalog/CatalogDiscovery';
import { MOOD_META, type ShelfStatus, type StoryDetailPayload } from '@/types/story';
import { formatUnitText, sanitizeExternalUrl } from '@/lib/utils/sanitize';
import { useShelf } from '@/lib/store/shelfStore';
import { getFavoriteIds, recordStoryView, toggleFavoriteStory } from '@/lib/store/personalization';

const StoryPlayer = dynamic(() => import('../player/StoryPlayer').then(m => m.StoryPlayer), {
  ssr: false,
  loading: () => (
    <div
      role="status"
      aria-label="Loading player"
      className="animate-pk-fade rounded-2xl border border-border bg-surface p-4"
    >
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-xl border border-border bg-bg p-6 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-accent" />
          <span className="font-display text-xs tracking-wide text-muted">Loading player…</span>
        </div>
        <div className="hidden space-y-3 rounded-2xl bg-bg p-4 lg:block">
          <div className="pk-shimmer h-4 w-28 rounded-md bg-elevated" />
          <div className="pk-shimmer h-9 w-full rounded-xl bg-elevated" />
          <div className="grid grid-cols-6 gap-1.5">
            {Array.from({ length: 18 }).map((_, i) => (
              <div key={i} className="pk-shimmer h-9 rounded-lg bg-elevated" />
            ))}
          </div>
        </div>
      </div>
    </div>
  ),
});

function getStatusLabels(isWatchable: boolean): Record<ShelfStatus, string> {
  return {
    in_progress: isWatchable ? 'Watching' : 'Reading',
    plan_to: isWatchable ? 'Plan to Watch' : 'Plan to Read',
    completed: 'Completed',
    paused: 'On Hold',
    dropped: 'Dropped',
  };
}

export function StoryHubClient({
  detail,
  trailerId = null,
  onlineEnabled = false,
  mediaOpen = false,
}: {
  detail: StoryDetailPayload;
  trailerId?: string | null;
  onlineEnabled?: boolean;
  mediaOpen?: boolean;
}) {
  const { story, siblings, bridges, recommendations } = detail;
  const {
    getEntry,
    upsertFromStory,
    updateStatus,
    incrementProgress,
    decrementProgress,
    mounted,
    syncTotals,
  } = useShelf();

  const [expandedSynopsis, setExpandedSynopsis] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  useEffect(() => {
    recordStoryView(story);
    setIsFavorite(getFavoriteIds().has(story.id));
  }, [story]);
  const entry = mounted ? getEntry(story.id) : undefined;
  React.useEffect(() => {
    const finalTotal = story.status === 'completed';
    if (entry && story.mediaType !== 'movie' && story.status !== 'unknown' &&
        (entry.totalUnits !== story.totalUnits || entry.finalTotal !== finalTotal) &&
        (story.totalUnits === null || entry.progress <= story.totalUnits)) {
      syncTotals({ [story.id]: { totalUnits: story.totalUnits, finalTotal } });
    }
  }, [entry, story, syncTotals]);
  const isWatchable =
    story.mediaType === 'movie' || story.mediaType === 'tv' || story.mediaType === 'anime';

  const safeLinks = story.externalLinks
    .map((link) => {
      const safeUrl = sanitizeExternalUrl(link.url);
      return safeUrl ? { ...link, url: safeUrl } : null;
    })
    .filter((l): l is NonNullable<typeof l> => l !== null);

  const isLongSynopsis = story.synopsis.length > 260;


  const otherFormats = siblings.filter(item => !bridges.some(b => b.targetStory.id === item.id));
  const metadata = [
    story.totalUnits ? formatUnitText(story.totalUnits, story.unitLabel) : null,
    story.status === 'unknown' || (story.mediaType === 'movie' && story.status === 'completed') ? null : story.status,
  ].filter(Boolean).join(' \u00b7 ');
  const related = detail.relations ?? [];
  const detailsUrl = '/story/' + story.id;
  const ActionIcon = isWatchable ? Play : BookOpen;
  const action = isWatchable ? 'Watch' : 'Read';

  if (mediaOpen) {
    return (
      <section aria-label={isWatchable ? 'Cozy Theater Player' : 'Chapter reader'} className="min-w-0 space-y-4 sm:space-y-5">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          <Link href={detailsUrl} aria-label="Back to details"
            className="inline-flex min-h-11 shrink-0 items-center gap-2 text-sm text-muted hover:text-accent">
            <ArrowLeft size={18} aria-hidden="true" /> Details
          </Link>
          <h1 className="line-clamp-2 min-w-0 break-words font-display text-lg font-semibold leading-tight text-ink sm:text-2xl">
            {story.title}
          </h1>
        </div>
        {isWatchable ? (
          <StoryPlayer key={story.id} story={story} trailer={trailerId} onlineEnabled={onlineEnabled} />
        ) : (
          <ChapterReader title={story.title}
            alternative={story.alternativeTitles?.[0] || story.nativeTitle || undefined}
            key={story.id} storyId={story.id} />
        )}
      </section>
    );
  }

  return (
    <div className="space-y-7 sm:space-y-10">
      <div className="space-y-4 sm:space-y-6">
        <Link href="/explore" className="inline-flex min-h-9 items-center gap-2 text-sm text-muted hover:text-accent">
          <ArrowLeft size={16} aria-hidden="true" /> Explore
        </Link>

        <section aria-labelledby="story-title" className="relative isolate">
          {story.bannerImage && (
            <div aria-hidden="true" className="pointer-events-none absolute -top-16 right-0 -z-10 hidden h-96 w-2/3 overflow-hidden opacity-25 [mask-image:radial-gradient(ellipse_at_center,black,transparent_70%)] md:block">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={story.bannerImage} alt="" className="h-full w-full object-cover" />
            </div>
          )}
          <div className="grid grid-cols-[30%_minmax(0,1fr)] items-center gap-4 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-x-8 lg:grid-cols-[15rem_minmax(0,1fr)]">
            <div className="aspect-[2/3] self-start overflow-hidden rounded-xl bg-surface shadow-cozy sm:row-span-3">
              <SafeCoverImage src={story.coverImage} alt="" mediaType={story.mediaType} className="h-full w-full" />
            </div>
            <div className="min-w-0 space-y-2 sm:pt-3">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted sm:text-sm">
                <MediaTypeBadge mediaType={story.mediaType} />
                {story.year && <span>{story.year}</span>}
                {story.rating !== null && <span className="inline-flex items-center gap-1 font-medium text-accent">
                  <Star size={13} fill="currentColor" aria-hidden="true" />{story.rating.toFixed(1)}
                </span>}
              </div>
              <h1 id="story-title" className="max-w-3xl break-words font-display text-xl font-semibold leading-tight tracking-tight text-ink min-[375px]:text-2xl sm:text-4xl lg:text-5xl">
                {story.title}
              </h1>
              {metadata && <p className="text-xs text-muted first-letter:uppercase sm:text-sm">{metadata}</p>}
            </div>
            <div className="col-span-2 max-w-2xl sm:col-span-1">
              <p className={'whitespace-pre-line break-words text-sm leading-relaxed text-ink sm:text-base sm:leading-relaxed ' +
                (!expandedSynopsis && isLongSynopsis ? 'line-clamp-3' : '')}>{story.synopsis}</p>
              {isLongSynopsis && <button aria-expanded={expandedSynopsis} onClick={() => setExpandedSynopsis(!expandedSynopsis)}
                className="mt-1 py-1 text-sm text-accent hover:underline">{expandedSynopsis ? 'Show less' : 'Read more'}</button>}
            </div>
            <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:gap-3">
              {story.status !== 'upcoming' && (
                <Link href={detailsUrl + '?open=1'} className={buttonClasses({ className: 'min-h-11 max-sm:flex-1' })}>
                  <ActionIcon size={16} aria-hidden="true" />{action}
                </Link>
              )}
              {entry ? (
                <Link href="/shelf" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent">
                  <Check size={16} aria-hidden="true" />On Your Shelf
                </Link>
              ) : (
                <Button variant="secondary" aria-label="Add to My Shelf" className="min-h-11 max-sm:flex-1"
                  onClick={() => upsertFromStory(story, 'plan_to')}>
                  <Bookmark size={16} aria-hidden="true" />Save
                </Button>
              )}
              <button aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'} aria-pressed={isFavorite}
                onClick={() => setIsFavorite(toggleFavoriteStory(story.id).isFavorite)}
                className="flex h-11 w-11 items-center justify-center text-muted hover:text-rose aria-pressed:text-rose">
                <Heart size={19} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
              </button>
            </div>
          </div>
          {entry && (
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 sm:ml-56 lg:ml-[17rem]">
              <select
                aria-label="Shelf status"
                value={entry.status}
                onChange={(e) => updateStatus(story.id, e.target.value as ShelfStatus)}
                className="min-h-11 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
              >
                {(Object.keys(getStatusLabels(isWatchable)) as ShelfStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {getStatusLabels(isWatchable)[st]}
                  </option>
                ))}
              </select>

              <div className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => decrementProgress(story.id)}
                  aria-label="Decrease progress"
                  className="h-11 w-11 flex items-center justify-center rounded-lg text-muted transition-all duration-150 hover:bg-elevated hover:text-ink active:scale-90"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="min-w-[4.5rem] text-center text-xs font-semibold tabular-nums text-ink">
                  {entry.progress}
                  {entry.totalUnits ? ` / ${entry.totalUnits}` : ''} {entry.unitLabel}
                </span>
                <button
                  type="button"
                  onClick={() => incrementProgress(story.id)}
                  aria-label="Increase progress"
                  className="h-11 w-11 flex items-center justify-center rounded-lg text-accent transition-all duration-150 hover:bg-elevated active:scale-90"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>

      <details className="group border-y border-border py-1">
        <summary className="cursor-pointer py-3 font-display text-lg font-semibold text-ink hover:text-accent">Story details</summary>
        <div className="space-y-2 break-words pb-4 text-sm text-muted">
          {story.nativeTitle && <p>{story.nativeTitle}</p>}
          {story.genres.length > 0 && <p>{story.genres.join(' / ')}</p>}
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {story.moods.map(mood => <Link key={mood} href={'/explore?mood=' + mood} className="text-accent hover:underline">
              {MOOD_META[mood].shortLabel}
            </Link>)}
          </div>
          {(story.director ||
            (story.cast && story.cast.length > 0) ||
            story.author ||
            story.artist ||
            story.latestChapter ||
            story.originalLanguage) && (
            <dl className="grid grid-cols-1 gap-x-6 gap-y-2 pt-3 text-sm sm:grid-cols-2">
              {story.director && (
                <div>
                  <dt className="text-muted">Director / Creator</dt>
                  <dd className="font-medium text-ink">{story.director}</dd>
                </div>
              )}
              {story.cast && story.cast.length > 0 && (
                <div>
                  <dt className="text-muted">Cast</dt>
                  <dd className="font-medium text-ink">
                    {story.cast.join(', ')}
                  </dd>
                </div>
              )}
              {story.author && (
                <div>
                  <dt className="text-muted">Author</dt>
                  <dd className="font-medium text-ink">{story.author}</dd>
                </div>
              )}
              {story.artist && story.artist !== story.author && (
                <div>
                  <dt className="text-muted">Artist</dt>
                  <dd className="font-medium text-ink">{story.artist}</dd>
                </div>
              )}
              {story.latestChapter && (
                <div>
                  <dt className="text-muted">Latest Chapter</dt>
                  <dd className="font-medium text-accent">{story.latestChapter}</dd>
                </div>
              )}
              {story.originalLanguage && (
                <div>
                  <dt className="text-muted">Original Language</dt>
                  <dd className="font-medium uppercase text-ink">
                    {story.originalLanguage}
                  </dd>
                </div>
              )}
            </dl>
          )}


        </div>
      </details>

      {!!related.length && (
        <details>
          <summary className="cursor-pointer font-display text-lg font-semibold text-ink">Seasons and related titles ({related.length})</summary>
          <div className="mt-3 grid gap-x-6 sm:grid-cols-2">
            {related.map(rel => (
              <Link key={rel.id} href={'/story/' + rel.id} className="flex min-w-0 items-center gap-3 py-3 text-sm hover:text-accent">
                <span className="shrink-0 text-xs text-muted">{rel.relationLabel}</span>
                <span className="min-w-0 flex-1 break-words">{rel.title}</span>
                <span className="text-xs text-muted">{[rel.year, rel.totalUnits ? rel.totalUnits + ' ' + rel.unitLabel : null].filter(Boolean).join(' / ')}</span>
              </Link>
            ))}
          </div>
        </details>
      )}

      {bridges.map(bridge => (
        <section key={bridge.id} className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-ink">Continue the story</h2>
          <Link href={'/story/' + bridge.targetStory.id} className="flex items-center gap-4 py-1">
            <div className="h-24 w-16 shrink-0 overflow-hidden rounded-lg">
              <SafeCoverImage src={bridge.targetStory.coverImage} alt="" mediaType={bridge.targetStory.mediaType} className="h-full w-full" />
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-xs text-muted">{bridge.fromCheckpoint}</p>
              <p className="font-medium text-accent">{bridge.toCheckpoint}</p>
              <p className="text-sm text-muted">{bridge.note}</p>
            </div>
            <ArrowRight size={17} className="shrink-0 text-accent" />
          </Link>
        </section>
      ))}
      {!!otherFormats.length && (
        <section className="space-y-3">
          <h2 className="font-display text-xl font-semibold text-ink">Other formats</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {otherFormats.map(item => (
              <Link key={item.id} href={'/story/' + item.id} className="flex items-center gap-3 hover:text-accent">
                <div className="h-20 w-14 shrink-0 overflow-hidden rounded-lg">
                  <SafeCoverImage src={item.coverImage} alt="" mediaType={item.mediaType} className="h-full w-full" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 font-display font-semibold">{item.title}</p>
                  <p className="mt-1 text-xs capitalize text-muted">{item.mediaType}{item.year && ' / ' + item.year}</p>
                </div>
                <ArrowRight size={16} className="text-accent" />
              </Link>
            ))}
          </div>
        </section>
      )}
      {safeLinks.length > 0 && (
        <section aria-labelledby="links-heading" className="space-y-3">
          <h2 id="links-heading" className="font-display text-xl font-semibold text-ink">
            Official links
          </h2>
          <div className="flex flex-wrap gap-x-5">
            {safeLinks.map((link) => (
              <a
                key={`${link.label}-${link.url}`}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 min-h-11 py-2 text-sm text-accent hover:underline"
              >
                {link.label}
                <ExternalLinkIcon className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      )}


      {!!recommendations.length && <Rail title="You might also like" items={recommendations} />}
    </div>
  );
}
