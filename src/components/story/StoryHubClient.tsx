'use client';

import React, { useEffect, useRef, useState } from 'react';

import { ChapterReader } from '@/components/reader/ChapterReader';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink as ExternalLinkIcon,
  Heart,
  Minus,
  Plus,
  Play,
  Star,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { Button, buttonClasses } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { MediaTypeBadge } from '@/components/ui/MediaTypeBadge';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { StoryRecommendations } from '@/components/story/StoryRecommendations';
import {
  CrossMediaContinuation,
  buildCrossMediaEntries,
} from '@/components/story/CrossMediaContinuation';
import { getContextualRecommendationHeading } from '@/lib/catalog/recommendations';
import { MOOD_META, type ShelfStatus, type StoryDetailPayload } from '@/types/story';
import { formatUnitText, sanitizeExternalUrl } from '@/lib/utils/sanitize';
import { useShelf } from '@/lib/store/shelfStore';
import { getFavoriteIds, recordStoryView, toggleFavoriteStory } from '@/lib/store/personalization';
import { useDragScroll } from '@/lib/hooks/useDragScroll';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';

const STATUS_DISPLAY: Record<string, string> = {
  completed: 'Completed',
  ongoing: 'Ongoing',
  upcoming: 'Upcoming',
  hiatus: 'Hiatus',
  cancelled: 'Cancelled',
};

export function formatLanguageName(code: string): string {
  const clean = code.trim();
  if (!clean) return '';
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      const display = new Intl.DisplayNames(['en'], { type: 'language' }).of(clean.toLowerCase());
      if (display && display.toLowerCase() !== clean.toLowerCase()) {
        return display;
      }
    }
  } catch {
    // Fall back to uppercase code
  }
  return clean.toUpperCase();
}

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
    plan_to: 'Saved for later',
    completed: 'Completed',
    paused: 'On hold',
    dropped: 'Archived',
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
  const { showToast } = useToast();
  const {
    getEntry,
    upsertFromStory,
    removeEntry,
    undoRemove,
    updateStatus,
    incrementProgress,
    decrementProgress,
    mounted,
    syncTotals,
  } = useShelf();

  const [expandedSynopsis, setExpandedSynopsis] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [relationFilter, setRelationFilter] = useState<string>('ALL');
  const {
    rail: castStripRef,
    dragging: castDragging,
    scroll: scrollCast,
    dragProps: castDragProps,
  } = useDragScroll();
  const castEdges = useScrollEdges(castStripRef, [story.id, story.castMembers?.length, story.cast?.length]);
  const {
    rail: relRailRef,
    dragging: relDragging,
    scroll: scrollRel,
    resetScroll: resetRelScroll,
    dragProps: relDragProps,
  } = useDragScroll();
  const allRelations = detail.relations ?? [];
  const crossMediaEntries = buildCrossMediaEntries({
    story,
    bridges,
    siblings,
    relations: allRelations,
  });
  const crossMediaTargetIds = new Set(crossMediaEntries.map((e) => e.targetId));
  const related = allRelations.filter((r) => !crossMediaTargetIds.has(r.id));
  const relationTypes = Array.from(new Set(related.map((r) => r.relationLabel)));
  const filteredRelated =
    relationFilter === 'ALL'
      ? related
      : related.filter((r) => r.relationLabel === relationFilter);
  const relEdges = useScrollEdges(relRailRef, [story.id, filteredRelated.length, relationFilter]);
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

  const metadata = [
    story.totalUnits ? formatUnitText(story.totalUnits, story.unitLabel) : null,
    story.status === 'unknown' || (story.mediaType === 'movie' && story.status === 'completed')
      ? null
      : STATUS_DISPLAY[story.status] ?? story.status,
  ].filter(Boolean).join(' \u00b7 ');
  const detailsUrl = '/story/' + story.id;
  const ActionIcon = isWatchable ? Play : BookOpen;
  const primaryActionLabel =
    entry && entry.progress > 0 && entry.status !== 'completed'
      ? story.mediaType === 'movie'
        ? 'Resume movie'
        : isWatchable
          ? `Continue episode ${entry.progress}`
          : `Continue chapter ${entry.progress}`
      : isWatchable
        ? 'Start watching'
        : 'Start reading';
  const heroRuntime =
    story.mediaType === 'movie' && (story.runtimeMinutes || story.totalUnits)
      ? (() => {
          const mins = story.runtimeMinutes ?? story.totalUnits ?? 0;
          if (mins >= 60) {
            const h = Math.floor(mins / 60);
            const m = mins % 60;
            return m > 0 ? `${h}h ${m}m` : `${h}h`;
          }
          return `${mins} min`;
        })()
      : null;

  const detailFields: { label: string; value: string; accent?: boolean }[] = [];
  if (story.nativeTitle && story.nativeTitle !== story.title) {
    detailFields.push({ label: 'Original title', value: story.nativeTitle });
  }
  if (story.mediaType === 'movie') {
    if (story.director) detailFields.push({ label: 'Director', value: story.director });
    if (story.releaseDate || story.year) {
      detailFields.push({ label: 'Release date', value: String(story.releaseDate || story.year) });
    }
    if (heroRuntime) detailFields.push({ label: 'Runtime', value: heroRuntime });
  } else if (story.mediaType === 'tv') {
    if (story.director) detailFields.push({ label: 'Creator', value: story.director });
    if (story.releaseDate || story.year) {
      detailFields.push({ label: 'First aired', value: String(story.releaseDate || story.year) });
    }
    if (story.totalUnits) detailFields.push({ label: 'Episodes', value: `${story.totalUnits} eps` });
  } else if (story.mediaType === 'anime') {
    detailFields.push({ label: 'Format', value: 'Anime' });
    if (story.releaseDate || story.year) {
      detailFields.push({ label: 'Released', value: String(story.releaseDate || story.year) });
    }
    if (story.totalUnits) detailFields.push({ label: 'Episodes', value: `${story.totalUnits} eps` });
  } else {
    if (story.author) detailFields.push({ label: 'Author', value: story.author });
    if (story.artist && story.artist !== story.author) {
      detailFields.push({ label: 'Artist', value: story.artist });
    }
    if (story.year) detailFields.push({ label: 'Published', value: String(story.year) });
    if (story.totalUnits) {
      detailFields.push({ label: 'Published chapters', value: `${story.totalUnits} ch` });
    }
    if (story.latestChapter) {
      detailFields.push({ label: 'Available chapters', value: story.latestChapter, accent: true });
    }
    detailFields.push({
      label: 'Format',
      value: story.mediaType === 'manhwa' ? 'Manhwa' : 'Manga',
    });
  }
  if (story.originalLanguage) {
    detailFields.push({
      label: story.mediaType === 'movie' || story.mediaType === 'tv' ? 'Language' : 'Origin',
      value: formatLanguageName(story.originalLanguage),
    });
  }
  if (story.status !== 'unknown' && !(story.mediaType === 'movie' && story.status === 'completed')) {
    detailFields.push({
      label: 'Status',
      value: STATUS_DISPLAY[story.status] ?? story.status,
    });
  }
  const visibleDetailFields = detailFields.slice(0, 9);

  if (mediaOpen) {
    const chainPrequels = related.filter((r) => r.relationType === 'PREQUEL' || r.relationType === 'PARENT');
    const chainSequels = related.filter((r) => r.relationType === 'SEQUEL');
    const showTopChain = story.mediaType !== 'anime' && (chainPrequels.length > 0 || chainSequels.length > 0);
    const runtimeText =
      story.mediaType === 'movie' && (story.runtimeMinutes || story.totalUnits)
        ? (() => {
            const mins = story.runtimeMinutes ?? story.totalUnits ?? 0;
            if (mins >= 60) {
              const h = Math.floor(mins / 60);
              const m = mins % 60;
              return m > 0 ? `${h}h ${m}m` : `${h}h`;
            }
            return `${mins} min`;
          })()
        : null;
    const screeningMeta =
      story.mediaType === 'movie'
        ? [
            story.year ? String(story.year) : null,
            (story.genres ?? []).slice(0, 3).join(', ') || null,
            runtimeText,
          ]
            .filter(Boolean)
            .join(' · ')
        : [
            story.mediaType === 'tv' ? 'Series' : story.mediaType.charAt(0).toUpperCase() + story.mediaType.slice(1),
            story.year ? String(story.year) : null,
            story.mediaType === 'tv' && (story.genres ?? []).length > 0
              ? story.genres.slice(0, 2).join(', ')
              : story.totalUnits
                ? formatUnitText(story.totalUnits, story.unitLabel)
                : null,
          ]
            .filter(Boolean)
            .join(' · ');

    return (
      <section
        aria-label={isWatchable ? 'Cozy Theater Player' : 'Chapter reader'}
        className={`mx-auto min-w-0 space-y-5 ${
          isWatchable
            ? 'max-w-[82rem]'
            : story.mediaType === 'manga'
              ? 'max-w-[700px]'
              : 'max-w-[780px]'
        }`}
      >
        <header className="flex min-w-0 items-center justify-between gap-4 border-b border-border pb-3.5">
          <div className="flex min-w-0 items-center gap-3.5">
            {!isWatchable && story.coverImage && (
              <Link
                href={detailsUrl}
                className="aspect-[2/3] w-9 shrink-0 overflow-hidden rounded bg-surface"
              >
                <SafeCoverImage
                  src={story.coverImage}
                  alt={story.title}
                  mediaType={story.mediaType}
                  className="h-full w-full object-cover"
                />
              </Link>
            )}
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-3 text-xs text-muted">
                <Link
                  href={detailsUrl}
                  aria-label="Back to details"
                  className="inline-flex min-h-8 w-fit shrink-0 items-center gap-1.5 font-medium text-muted transition-colors duration-150 hover:text-accent"
                >
                  <ArrowLeft size={14} aria-hidden="true" />
                  <span>Details</span>
                </Link>
                {screeningMeta && (
                  <>
                    <span aria-hidden="true" className="text-border">/</span>
                    <span className="truncate">{screeningMeta}</span>
                  </>
                )}
              </div>
              <h1 className="line-clamp-2 min-w-0 break-words font-display text-xl font-semibold leading-snug tracking-tight text-ink sm:text-[1.65rem]">
                {story.title}
              </h1>
            </div>
          </div>
        </header>
        {showTopChain && (
          <nav aria-label="Seasons and related parts" className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border pb-3 text-xs">
            <span className="text-muted">
              {story.mediaType === 'movie' ? 'Parts' : 'Series'}
            </span>
            {chainPrequels.map((rel) => (
              <Link
                key={rel.id}
                href={`/story/${rel.id}?open=1`}
                title={rel.title}
                className="inline-flex items-center gap-1.5 text-muted transition-colors duration-150 hover:text-ink"
              >
                <span className="max-w-[14rem] truncate">{rel.title}</span>
                <span className="text-[11px] opacity-75">({rel.relationLabel})</span>
              </Link>
            ))}
            <span
              aria-current="page"
              title={story.title}
              className="inline-flex items-center gap-1.5 border-b-2 border-accent pb-0.5 font-medium text-ink"
            >
              <span className="max-w-[16rem] truncate">{story.title}</span>
            </span>
            {chainSequels.map((rel) => (
              <Link
                key={rel.id}
                href={`/story/${rel.id}?open=1`}
                title={rel.title}
                className="inline-flex items-center gap-1.5 text-muted transition-colors duration-150 hover:text-accent"
              >
                <span className="max-w-[14rem] truncate">{rel.title}</span>
                <span className="text-[11px] text-accent">({rel.relationLabel})</span>
              </Link>
            ))}
          </nav>
        )}
        {isWatchable ? (
          <>
            <StoryPlayer key={story.id} story={story} trailer={trailerId} onlineEnabled={onlineEnabled} relations={related} />

            {/* Full-Width Editorial Story Information (70%) + Continue the Story (30%) */}
            <div
              className={`border-t border-border pt-6 ${
                bridges.length > 0
                  ? 'grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] lg:items-start lg:gap-8'
                  : ''
              }`}
            >
              <aside aria-label={`About ${story.title}`} className="min-w-0">
                <div className="flex items-start gap-4 sm:gap-5">
                  <Link
                    href={detailsUrl}
                    className="aspect-[2/3] w-[76px] shrink-0 overflow-hidden rounded-lg bg-surface sm:w-[92px]"
                  >
                    <SafeCoverImage
                      src={story.coverImage}
                      alt={story.title}
                      mediaType={story.mediaType}
                      className="h-full w-full object-cover"
                    />
                  </Link>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div>
                      <h2 className="font-display text-base font-semibold tracking-tight text-ink sm:text-lg">
                        About {story.title}
                      </h2>
                      <p className="mt-0.5 text-xs text-muted">
                        {[
                          story.year ? String(story.year) : null,
                          ...(story.genres ?? []).slice(0, 3),
                          runtimeText ?? (story.totalUnits ? formatUnitText(story.totalUnits, story.unitLabel) : null),
                          story.mediaType === 'movie' && story.director ? `Directed by ${story.director}` : null,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>
                    </div>
                    {story.synopsis && (
                      <div className="max-w-[65ch] space-y-1">
                        <p className={`text-sm leading-relaxed text-muted ${expandedSynopsis ? '' : 'line-clamp-3'}`}>
                          {story.synopsis}
                        </p>
                        {isLongSynopsis && (
                          <button
                            type="button"
                            onClick={() => setExpandedSynopsis((v) => !v)}
                            className="text-xs font-medium text-muted transition-colors hover:text-ink"
                          >
                            {expandedSynopsis ? 'Show less' : 'Read more'}
                          </button>
                        )}
                      </div>
                    )}
                    <Link
                      href={detailsUrl}
                      className="inline-block pt-0.5 text-xs font-medium text-accent transition-colors hover:text-ink"
                    >
                      {story.mediaType === 'movie' ? 'View movie details' : 'View series details'}
                    </Link>
                  </div>
                </div>
              </aside>

              {bridges.length > 0 && (
                <aside
                  aria-label="Continue the story"
                  className="min-w-0 border-t border-border pt-5 lg:border-l lg:border-t-0 lg:pl-7 lg:pt-0"
                >
                  <Link
                    href={`/story/${bridges[0].targetStory.id}?open=1`}
                    className="group flex items-start gap-3.5 transition-colors"
                  >
                    <div className="aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-md bg-surface">
                      <SafeCoverImage
                        src={bridges[0].targetStory.coverImage}
                        alt={bridges[0].targetStory.title}
                        mediaType={bridges[0].targetStory.mediaType}
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-[11px] font-medium text-muted">Continue the story</p>
                      <h3 className="line-clamp-2 font-display text-sm font-semibold leading-snug text-ink transition-colors group-hover:text-accent">
                        {bridges[0].targetStory.title}
                      </h3>
                      <span className="inline-flex items-center gap-1.5 pt-0.5 text-xs font-medium text-accent transition-colors group-hover:text-ink">
                        <span>Read original {bridges[0].targetStory.mediaType}</span>
                        <ArrowRight
                          size={13}
                          aria-hidden="true"
                          className="transition-transform duration-150 group-hover:translate-x-0.5"
                        />
                      </span>
                    </div>
                  </Link>
                </aside>
              )}
            </div>
          </>
        ) : (
          <ChapterReader
            title={story.title}
            alternative={story.alternativeTitles?.[0] || story.nativeTitle || undefined}
            alternativeTitles={[
              ...(story.alternativeTitles ?? []),
              ...(story.nativeTitle ? [story.nativeTitle] : []),
            ]}
            mediaType={story.mediaType === 'manhwa' ? 'manhwa' : 'manga'}
            seriesStatus={story.status}
            originalLanguage={story.originalLanguage}
            year={story.year}
            author={story.author}
            anilistId={
              /^anilist-(?:manga|manhwa)-(\d+)$/.test(story.id)
                ? Number(story.id.match(/(\d+)$/)?.[1])
                : undefined
            }
            malId={story.malId ?? undefined}
            externalLinks={story.externalLinks}
            detailsUrl={detailsUrl}
            key={story.id}
            storyId={story.id}
          />
        )}
      </section>
    );
  }

  return (
    <div className="space-y-8 sm:space-y-10">
      <div className="space-y-4 sm:space-y-5">
        <Link href="/explore" className="inline-flex min-h-9 items-center gap-2 text-sm text-muted transition-colors duration-150 hover:text-accent">
          <ArrowLeft size={16} aria-hidden="true" /> Explore
        </Link>

        <section
          aria-labelledby="story-title"
          className="relative isolate overflow-hidden rounded-2xl py-2 sm:py-4"
        >
          {(story.bannerImage || story.coverImage) && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 -z-10 hidden w-[74%] overflow-hidden md:block"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={story.bannerImage || story.coverImage || ''}
                alt=""
                className={`h-full w-full object-cover object-center ${
                  story.bannerImage ? 'opacity-45' : 'opacity-20 blur-[2px] scale-105'
                }`}
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(90deg, var(--bg) 0%, color-mix(in srgb, var(--bg) 82%, transparent) 42%, transparent 100%)',
                }}
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(180deg, color-mix(in srgb, var(--bg) 40%, transparent) 0%, transparent 25%, transparent 65%, var(--bg) 100%)',
                }}
              />
            </div>
          )}

          <div className="grid grid-cols-[32%_minmax(0,1fr)] items-start gap-4 sm:grid-cols-[12.5rem_minmax(0,1fr)] sm:gap-x-8 lg:grid-cols-[14.5rem_minmax(0,1fr)]">
            <div className="aspect-[2/3] overflow-hidden rounded-xl bg-surface shadow-cozy transition-transform duration-200 sm:row-span-3">
              <SafeCoverImage src={story.coverImage} alt="" mediaType={story.mediaType} className="h-full w-full" />
            </div>

            <div className="min-w-0 space-y-2 sm:pt-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted sm:text-sm">
                <MediaTypeBadge mediaType={story.mediaType} />
                {story.year && <span className="tabular-nums">{story.year}</span>}
                {story.rating !== null && (
                  <span className="inline-flex items-center gap-1 font-medium tabular-nums text-accent">
                    <Star size={13} fill="currentColor" aria-hidden="true" />
                    {story.rating.toFixed(1)}
                  </span>
                )}
                {metadata && <span className="hidden sm:inline">· {metadata}</span>}
              </div>

              <h1
                id="story-title"
                className="max-w-3xl break-words font-display text-xl font-semibold leading-tight tracking-tight text-ink min-[375px]:text-2xl sm:text-4xl lg:text-[2.75rem]"
              >
                {story.title}
              </h1>

              {story.nativeTitle && story.nativeTitle !== story.title && (
                <p className="truncate text-xs text-muted sm:text-sm">{story.nativeTitle}</p>
              )}
              {metadata && (
                <p className="text-xs text-muted sm:hidden">{metadata}</p>
              )}
            </div>

            <div className="col-span-2 max-w-2xl sm:col-span-1">
              <p
                className={
                  'whitespace-pre-line break-words text-sm leading-relaxed text-ink/90 sm:text-[15px] sm:leading-relaxed ' +
                  (!expandedSynopsis && isLongSynopsis ? 'line-clamp-3' : '')
                }
              >
                {story.synopsis}
              </p>
              {isLongSynopsis && (
                <button
                  type="button"
                  aria-expanded={expandedSynopsis}
                  onClick={() => setExpandedSynopsis(!expandedSynopsis)}
                  className="mt-1 py-1 text-xs font-medium text-accent transition-colors duration-150 hover:underline sm:text-sm"
                >
                  {expandedSynopsis ? 'Show less' : 'Read more'}
                </button>
              )}
            </div>

            <div className="col-span-2 flex flex-wrap items-center gap-2.5 pt-1 sm:col-span-1 sm:gap-3">
              {story.status !== 'upcoming' && (
                <Link
                  href={detailsUrl + '?open=1'}
                  className={buttonClasses({ className: 'min-h-11 px-5 max-sm:flex-1' })}
                >
                  <ActionIcon size={16} aria-hidden="true" />
                  <span>{primaryActionLabel}</span>
                </Link>
              )}
              {entry ? (
                <button
                  type="button"
                  onClick={() => {
                    removeEntry(story.id);
                    showToast({
                      message: `Removed "${story.title}" from My Shelf`,
                      actionLabel: 'Undo',
                      onAction: undoRemove,
                    });
                  }}
                  aria-label="Remove from My Shelf"
                  aria-pressed="true"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-[10px] border border-accent/40 bg-surface px-4 text-sm font-medium text-accent transition-colors duration-150 hover:border-rose hover:text-rose"
                >
                  <Check size={15} aria-hidden="true" />
                  <span>On Your Shelf</span>
                </button>
              ) : (
                <Button
                  variant="secondary"
                  aria-label="Add to My Shelf"
                  className="min-h-11 max-sm:flex-1"
                  onClick={() => {
                    upsertFromStory(story, 'plan_to');
                    showToast({
                      message: `Saved "${story.title}" to My Shelf`,
                      tone: 'success',
                    });
                  }}
                >
                  <Bookmark size={16} aria-hidden="true" />
                  <span>Save</span>
                </Button>
              )}
              <button
                type="button"
                aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                aria-pressed={isFavorite}
                onClick={() => setIsFavorite(toggleFavoriteStory(story.id).isFavorite)}
                className="flex h-11 w-11 items-center justify-center rounded-lg border border-transparent text-muted transition-colors duration-150 hover:border-border hover:bg-surface hover:text-rose aria-pressed:text-rose"
              >
                <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
              </button>
            </div>
          </div>
          {entry && (
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 sm:ml-[14.5rem] lg:ml-[16.5rem]">
              <Select
                aria-label="Shelf status"
                value={entry.status}
                onValueChange={(v) => updateStatus(story.id, v as ShelfStatus)}
                options={(Object.keys(getStatusLabels(isWatchable)) as ShelfStatus[]).map((st) => ({
                  value: st,
                  label: getStatusLabels(isWatchable)[st],
                }))}
              />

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

      <section aria-labelledby="story-details-heading" className="space-y-6 border-t border-border pt-6">
        <div
          className={
            safeLinks.length > 0
              ? 'grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start'
              : 'space-y-4'
          }
        >
          <div className="min-w-0 space-y-5">
            <h2 id="story-details-heading" className="font-display text-xl font-semibold tracking-tight text-ink">
              Story details
            </h2>

            {visibleDetailFields.length > 0 && (
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm sm:grid-cols-3 lg:grid-cols-4">
                {visibleDetailFields.map((field) => (
                  <div key={field.label} className="min-w-0">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-muted">
                      {field.label}
                    </dt>
                    <dd
                      className={`mt-1 break-words font-medium ${
                        field.accent ? 'text-accent' : 'text-ink'
                      }`}
                    >
                      {field.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}

            {(story.genres.length > 0 || story.moods.length > 0) && (
              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-8">
                {story.genres.length > 0 && (
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5 text-xs">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
                      Genres
                    </span>
                    {story.genres.map((genre) => (
                      <Link
                        key={genre}
                        href={`/explore?q=${encodeURIComponent(genre)}`}
                        className="text-ink/90 transition-colors duration-150 hover:text-accent hover:underline"
                      >
                        {genre}
                      </Link>
                    ))}
                  </div>
                )}

                {story.moods.length > 0 && (
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5 text-xs">
                    <span className="text-[11px] font-medium uppercase tracking-wider text-muted">
                      Collections
                    </span>
                    {story.moods.map((mood) => (
                      <Link
                        key={mood}
                        href={`/explore?mood=${mood}`}
                        className="font-medium text-accent transition-colors duration-150 hover:underline"
                      >
                        {MOOD_META[mood].shortLabel}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {safeLinks.length > 0 && (
            <aside aria-labelledby="links-heading" className="min-w-0 space-y-2.5 lg:border-l lg:border-border lg:pl-6">
              <h3 id="links-heading" className="text-[11px] font-medium uppercase tracking-wider text-muted">
                Official links
              </h3>
              <div className="divide-y divide-border rounded-xl border border-border bg-surface/60">
                {safeLinks.map((link) => {
                  const linkVerb =
                    link.kind === 'read'
                      ? 'Read officially'
                      : link.kind === 'watch'
                        ? 'Watch officially'
                        : 'Open';
                  return (
                    <a
                      key={`${link.label}-${link.url}`}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-11 items-center justify-between gap-3 px-3.5 py-2 text-xs transition-colors duration-150 hover:bg-elevated hover:text-accent"
                    >
                      <span className="font-medium text-ink">{link.label}</span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-accent">
                        <span>{linkVerb}</span>
                        <ExternalLinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </a>
                  );
                })}
              </div>
            </aside>
          )}
        </div>

        {/* Cast with portraits + smooth scroll controls */}
        {((story.castMembers && story.castMembers.length > 0) || (story.cast && story.cast.length > 0)) && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-semibold text-ink">Cast</h3>
              {(castEdges.canScrollLeft || castEdges.canScrollRight) && (
                <div className="hidden items-center gap-1.5 sm:flex">
                  <button
                    type="button"
                    aria-label="Scroll cast left"
                    disabled={!castEdges.canScrollLeft}
                    onClick={() => scrollCast(-1)}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-surface text-muted transition-all hover:border-accent hover:text-accent active:scale-90 disabled:opacity-35"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll cast right"
                    disabled={!castEdges.canScrollRight}
                    onClick={() => scrollCast(1)}
                    className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-surface text-muted transition-all hover:border-accent hover:text-accent active:scale-90 disabled:opacity-35"
                  >
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
            <div className="relative min-w-0">
              <div
                ref={castStripRef}
                {...castDragProps}
                className={`no-scrollbar flex gap-3.5 overflow-x-auto pb-1 pr-4 select-none [&_img]:[-webkit-user-drag:none] ${
                  castDragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
              >
                {(story.castMembers && story.castMembers.length > 0
                  ? story.castMembers
                  : (story.cast ?? []).map((name) => ({ name, character: null, photo: null }))
                ).map((member) => {
                  const initials = member.name
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((p) => p[0]?.toUpperCase() ?? '')
                    .join('');
                  return (
                    <div
                      key={`${member.name}-${member.character ?? ''}`}
                      className="w-[6.25rem] shrink-0 space-y-1.5"
                    >
                      <div className="aspect-[3/4] w-full overflow-hidden rounded-xl border border-border bg-surface">
                        {member.photo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={member.photo}
                            alt={member.name}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover object-top"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center font-display text-lg font-semibold text-muted">
                            {initials || '—'}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs font-medium leading-snug text-ink">
                          {member.name}
                        </p>
                        {member.character && (
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-muted">
                            {member.character}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {castEdges.canScrollLeft && (
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-bg to-transparent" />
              )}
              {castEdges.canScrollRight && (
                <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-bg to-transparent" />
              )}
            </div>
          </div>
        )}
      </section>

      <CrossMediaContinuation story={story} entries={crossMediaEntries} />

      {!!related.length && (
        <section aria-labelledby="related-titles-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="related-titles-heading" className="font-display text-xl font-semibold tracking-tight text-ink">
              {`Seasons & related titles (${filteredRelated.length})`}
            </h2>
            <div className="flex items-center gap-2">
              {relationTypes.length > 1 && (
                <Select
                  aria-label="Filter related titles"
                  size="sm"
                  value={relationFilter}
                  onValueChange={(v) => {
                    setRelationFilter(v);
                    resetRelScroll();
                  }}
                  options={[
                    { value: 'ALL', label: `All (${related.length})` },
                    ...relationTypes.map((label) => ({ value: label, label })),
                  ]}
                />
              )}
              {(relEdges.canScrollLeft || relEdges.canScrollRight) && (
                <div className="hidden items-center gap-1.5 sm:flex">
                  <button
                    type="button"
                    aria-label="Scroll related titles left"
                    disabled={!relEdges.canScrollLeft}
                    onClick={() => scrollRel(-1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors duration-150 hover:border-accent hover:text-accent disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll related titles right"
                    disabled={!relEdges.canScrollRight}
                    onClick={() => scrollRel(1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors duration-150 hover:border-accent hover:text-accent disabled:opacity-35"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="relative min-w-0">
            <div
              ref={relRailRef}
              tabIndex={0}
              aria-label="Seasons and related titles"
              {...relDragProps}
              onKeyDown={(e) => {
                if (e.key === 'ArrowRight') {
                  e.preventDefault();
                  scrollRel(1);
                } else if (e.key === 'ArrowLeft') {
                  e.preventDefault();
                  scrollRel(-1);
                }
              }}
              className={`no-scrollbar flex gap-4 overflow-x-auto pb-2 pt-1 select-none focus:outline-none sm:gap-5 [&_a]:[-webkit-user-drag:none] [&_img]:[-webkit-user-drag:none] [@media(pointer:coarse)]:snap-x [@media(pointer:coarse)]:snap-proximity ${
                relDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {filteredRelated.map((rel) => {
                const subMeta = [
                  rel.year,
                  rel.totalUnits ? `${rel.totalUnits} ${rel.unitLabel}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ');

                return (
                  <Link
                    key={rel.id}
                    href={`/story/${rel.id}`}
                    className="group w-[40%] max-w-[10.5rem] shrink-0 snap-start sm:w-[25%] md:w-[19%] lg:w-[15.5%]"
                  >
                    <div
                      className={`aspect-[2/3] overflow-hidden rounded-xl bg-surface shadow-cozy transition-transform duration-200 ease-out ${
                        relDragging ? '' : 'group-hover:-translate-y-0.5'
                      }`}
                    >
                      <SafeCoverImage
                        src={rel.coverImage}
                        alt={rel.title}
                        mediaType={rel.mediaType}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <p className="mt-2 text-[11px] font-medium text-accent">{rel.relationLabel}</p>
                    <p className="mt-0.5 line-clamp-2 text-sm font-medium leading-snug text-ink transition-colors duration-150 group-hover:text-accent">
                      {rel.title}
                    </p>
                    {subMeta && <p className="mt-0.5 text-[11px] text-muted">{subMeta}</p>}
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {!!recommendations.length && (
        <StoryRecommendations
          title={getContextualRecommendationHeading(story)}
          items={recommendations}
        />
      )}
    </div>
  );
}
