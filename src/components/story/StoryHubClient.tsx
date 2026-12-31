'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React, { useEffect, useState } from 'react';

import { ChapterReader } from '@/components/reader/ChapterReader';
import Link from 'next/link';
import {
  ArrowLeft,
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
import { MediaTypeBadge } from '@/components/ui/MediaTypeBadge';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { StoryRecommendations } from '@/components/story/StoryRecommendations';
import { StoryMediaLoading } from '@/components/story/StoryMediaLoading';
import { ChapterBrowser } from '@/components/story/ChapterBrowser';
import {
  CrossMediaContinuation,
  WatchContinuation,
  buildCrossMediaEntries,
} from '@/components/story/CrossMediaContinuation';
import { getContextualRecommendationHeading } from '@/lib/catalog/recommendations';
import { seasonEntryLabel, seasonSelectOptions } from '@/lib/catalog/animeSeasons';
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

const ORIGIN_NAMES: Record<string, string> = {
  jp: 'Japanese',
  ja: 'Japanese',
  kr: 'Korean',
  ko: 'Korean',
  cn: 'Chinese',
  zh: 'Chinese',
  'zh-cn': 'Chinese',
  'zh-hk': 'Chinese',
  tw: 'Chinese',
  en: 'English',
  us: 'English',
  gb: 'English',
  fr: 'French',
  es: 'Spanish',
  de: 'German',
};

export function formatLanguageName(code: string): string {
  const clean = code.trim();
  if (!clean) return '';
  const mapped = ORIGIN_NAMES[clean.toLowerCase()];
  if (mapped) return mapped;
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

function cleanOfficialLinkLabel(label: string): string {
  return label.replace(/^(?:View|Watch|Read)\s+on\s+/i, '').trim() || label;
}

const StoryPlayer = dynamic(() => import('../player/StoryPlayer').then(m => m.StoryPlayer), {
  ssr: false,
  loading: () => <StoryMediaLoading mode="watch" />,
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
  onlineEnabled = false,
  authorizedEnabled = false,
  movieTvFeedEnabled = false,
  mediaOpen = false,
  initialChapter,
}: {
  detail: StoryDetailPayload;
  trailerId?: string | null;
  onlineEnabled?: boolean;
  authorizedEnabled?: boolean;
  movieTvFeedEnabled?: boolean;
  mediaOpen?: boolean;
  initialChapter?: string;
}) {
  const { story, siblings, bridges, recommendations } = detail;
  const {
    getEntry,
    upsertFromStory,
    removeEntry,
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
  const animeSeasons = detail.animeSeasons ?? [];
  const seasonById = new Map(animeSeasons.map((item) => [item.id, item]));
  const seasonOrder = new Map(seasonSelectOptions(animeSeasons).map((item, index) => [item.value, index]));
  const crossMediaEntries = buildCrossMediaEntries({
    story,
    bridges,
    siblings,
    relations: allRelations,
    animeSeasons,
    liveCheckpoints: detail.liveCheckpoints,
  });
  const crossMediaTargetIds = new Set(crossMediaEntries.map((e) => e.targetId));
  const related = [
    ...allRelations.filter((r) => !crossMediaTargetIds.has(r.id)),
    ...animeSeasons.filter((item) => item.id !== story.id && !allRelations.some((r) => r.id === item.id))
      .map((item) => ({
        id: item.id, title: item.title, coverImage: item.coverImage, mediaType: 'anime' as const,
        relationType: 'OTHER' as const, relationLabel: seasonEntryLabel(item),
        year: null, totalUnits: null, unitLabel: 'eps' as const,
      })),
  ].sort((a, b) => (seasonOrder.get(a.id) ?? Infinity) - (seasonOrder.get(b.id) ?? Infinity));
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
  const detailsUrl = storyPath(story);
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
  const genreKeys = new Set(story.genres.map((g) => g.toLowerCase()));
  const uniqueMoods = story.moods.filter(
    (m) => !genreKeys.has(MOOD_META[m].shortLabel.toLowerCase())
  );
  const hasTaxonomyOrLinks =
    story.genres.length > 0 || uniqueMoods.length > 0 || safeLinks.length > 0;

  if (mediaOpen && isWatchable) {
    return (
      <section aria-label="Watch" className="mx-auto min-w-0 max-w-[76rem] space-y-3">
        <Link href={detailsUrl} className="pk-touch-target inline-flex min-h-9 items-center gap-2 text-xs font-medium text-muted hover:text-accent"><ArrowLeft size={15} /> Story details</Link>
        <StoryPlayer key={story.id} story={story} onlineEnabled={onlineEnabled} authorizedEnabled={authorizedEnabled} movieTvFeedEnabled={movieTvFeedEnabled} relations={related} animeSeasons={animeSeasons}
          renderContinuation={story.mediaType === 'anime' ? (season, episode) => <WatchContinuation entries={buildCrossMediaEntries({ story, bridges, siblings: [], relations: allRelations.filter(r => ['SOURCE', 'ADAPTATION', 'PARENT'].includes(r.relationType) && (r.mediaType === 'manga' || r.mediaType === 'manhwa')), animeSeasons, liveCheckpoints: detail.liveCheckpoints })} season={season} episode={episode} /> : undefined}>
          {story.synopsis && <section aria-label={"About " + story.title} className="watch-about space-y-4">
            <h2 className="font-display text-2xl font-semibold">About {story.title}</h2>
            <div className="flex items-start gap-4">
              {story.coverImage && <SafeCoverImage src={story.coverImage} alt="" mediaType={story.mediaType} variant="thumbnail" className="aspect-[2/3] w-20 shrink-0 rounded-md object-cover sm:w-24" />}
              <div className="max-w-[65ch] space-y-1">
                <p className={"text-sm leading-relaxed " + (expandedSynopsis ? "" : "line-clamp-4")}>{story.synopsis}</p>
                {story.genres.length > 0 && <p className="watch-about-genres">{story.genres.join(' · ')}</p>}
                {isLongSynopsis && <button type="button" onClick={() => setExpandedSynopsis(!expandedSynopsis)} className="pk-touch-target min-h-8 text-xs underline underline-offset-4">{expandedSynopsis ? "Show less" : "Read more"}</button>}
              </div>
            </div>
          </section>}
        </StoryPlayer>
      </section>
    );
  }
  if (mediaOpen) {
    return (
      <section aria-label="Chapter reader" className="-mx-5 min-w-0 sm:-mx-8 lg:-mx-10">
        <ChapterReader initialChapter={initialChapter}
            story={story}
            readingAdaptations={detail.readingAdaptations}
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
          className="story-hero relative isolate overflow-hidden"
        >
          {story.bannerImage && (
            <div
              aria-hidden="true"
              className="story-hero-backdrop pointer-events-none absolute inset-0 -z-10 overflow-hidden"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={story.bannerImage}
                alt=""
                onError={(event) => { event.currentTarget.style.display = 'none'; }}
                className="h-full w-full object-cover object-right"
              />
            </div>
          )}

          <div className="story-hero-layout">
            <div className="story-hero-cover">
              <div className="story-hero-cover-art aspect-[2/3] overflow-hidden">
                <SafeCoverImage src={story.coverImage} alt="" mediaType={story.mediaType} priority className="h-full w-full" />
              </div>
            </div>

            <div className="story-hero-copy min-w-0 space-y-4">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted sm:text-sm">
                  <MediaTypeBadge mediaType={story.mediaType} />
                  {story.year && <span className="tabular-nums">{story.year}</span>}
                  {story.rating !== null && (
                    <span className="inline-flex items-center gap-1 font-medium tabular-nums text-accent">
                      <Star size={13} fill="currentColor" aria-hidden="true" />
                      {story.rating.toFixed(1)}
                    </span>
                  )}
                  {metadata && <span>· {metadata}</span>}
                </div>

                <h1
                  id="story-title"
                  className="max-w-3xl break-words font-display text-[clamp(2rem,4vw,3.5rem)] font-medium leading-[1.08] tracking-tight text-ink"
                >
                  {story.title}
                </h1>

                {story.nativeTitle && story.nativeTitle !== story.title && (
                  <p className="break-words text-sm text-muted">{story.nativeTitle}</p>
                )}
              </div>

              <div className="max-w-2xl">
                <p
                  className={
                    'whitespace-pre-line break-words text-sm leading-relaxed text-ink sm:text-[15px] sm:leading-relaxed ' +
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

              <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                {story.status !== 'upcoming' && (
                  <Link
                    href={detailsUrl + '?open=1'}
                    className={buttonClasses({
                      className: 'min-h-11 w-full justify-center whitespace-nowrap px-5 sm:w-auto',
                    })}
                  >
                    <ActionIcon size={16} className="shrink-0" aria-hidden="true" />
                    <span>{primaryActionLabel}</span>
                  </Link>
                )}
                <div className="flex items-center gap-2.5 sm:contents">
                  {entry ? (
                    <button
                      type="button"
                      onClick={() => {
                        removeEntry(story.id);
                      }}
                      aria-label="Remove from My Shelf"
                      aria-pressed="true"
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border border-accent/40 bg-surface px-4 text-sm font-medium text-accent transition-colors duration-150 hover:border-rose hover:text-rose sm:flex-none"
                    >
                      <Check size={15} className="shrink-0" aria-hidden="true" />
                      <span>On Your Shelf</span>
                    </button>
                  ) : (
                    <Button
                      variant="secondary"
                      aria-label="Add to My Shelf"
                      className="min-h-11 flex-1 justify-center whitespace-nowrap sm:flex-none"
                      onClick={() => {
                        upsertFromStory(story, 'plan_to');
                      }}
                    >
                      <Bookmark size={16} className="shrink-0" aria-hidden="true" />
                      <span>Add to My Shelf</span>
                    </Button>
                  )}
                  <button
                    type="button"
                    aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                    aria-pressed={isFavorite}
                    onClick={() => setIsFavorite(toggleFavoriteStory(story.id).isFavorite)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border border-border bg-surface text-muted transition-colors duration-150 hover:bg-elevated hover:text-rose aria-pressed:text-rose"
                  >
                    <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
                  </button>
                </div>
              </div>
            {entry && (
              <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                <Select
                  aria-label="Shelf status"
                  className="min-w-0 flex-1 sm:flex-none"
                  value={entry.status}
                  onValueChange={(v) => updateStatus(story.id, v as ShelfStatus)}
                  options={(Object.keys(getStatusLabels(isWatchable)) as ShelfStatus[]).map((st) => ({
                    value: st,
                    label: getStatusLabels(isWatchable)[st],
                  }))}
                />

                <div className="inline-flex h-10 shrink-0 items-center rounded-[10px] border border-border-subtle bg-surface/80 sm:h-11">
                  <button
                    type="button"
                    onClick={() => decrementProgress(story.id)}
                    aria-label="Decrease progress"
                    className="flex h-full w-9 items-center justify-center rounded-l-[10px] text-muted transition-all duration-150 hover:bg-elevated hover:text-ink active:scale-90 sm:w-10"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="min-w-[3.75rem] px-1.5 text-center text-xs font-semibold tabular-nums text-ink sm:min-w-[4.5rem]">
                    {entry.progress}
                    {entry.totalUnits ? ` / ${entry.totalUnits}` : ''} {entry.unitLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => incrementProgress(story.id)}
                    aria-label="Increase progress"
                    className="flex h-full w-9 items-center justify-center rounded-r-[10px] text-accent transition-all duration-150 hover:bg-elevated active:scale-90 sm:w-10"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}
            </div>
          </div>
        </section>
      </div>

      {(story.mediaType === 'manga' || story.mediaType === 'manhwa') && <ChapterBrowser key={story.id} story={story} />}
      <section aria-labelledby="story-details-heading" className="space-y-6 border-t border-border-subtle pt-8">
        <div className="space-y-4">
          <h2 id="story-details-heading" className="font-display text-2xl font-semibold tracking-tight text-ink">
            Story details
          </h2>

          {(visibleDetailFields.length > 0 || hasTaxonomyOrLinks) && (
            <div
              className={
                visibleDetailFields.length > 0 && hasTaxonomyOrLinks
                  ? 'grid overflow-hidden rounded-xl border border-border-subtle bg-surface/45 divide-y divide-border-subtle/70 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:divide-x lg:divide-y-0'
                  : 'overflow-hidden rounded-xl border border-border-subtle bg-surface/45'
              }
            >
              {visibleDetailFields.length > 0 && (
                <dl
                  className={
                    hasTaxonomyOrLinks
                      ? 'divide-y divide-border-subtle/60 px-5 py-1.5 sm:px-6'
                      : 'grid divide-y divide-border-subtle/60 px-5 py-1.5 sm:grid-cols-2 sm:gap-x-10 sm:divide-y-0 sm:px-6'
                  }
                >
                  {visibleDetailFields.map((field) => (
                    <div
                      key={field.label}
                      className={`flex items-baseline justify-between gap-6 py-3.5 text-sm ${
                        hasTaxonomyOrLinks ? '' : 'sm:border-b sm:border-border-subtle/60'
                      }`}
                    >
                      <dt className="shrink-0 text-[13px] text-muted">
                        {field.label}
                      </dt>
                      <dd
                        className={`min-w-0 break-words text-right text-[14px] font-medium leading-snug tabular-nums ${
                          field.accent ? 'text-accent' : 'text-ink'
                        }`}
                      >
                        {field.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}

              {hasTaxonomyOrLinks && (
                <div className="flex min-w-0 flex-col divide-y divide-border-subtle/60 px-5 py-1.5 sm:px-6">
                  {story.genres.length > 0 && (
                    <div className="py-4">
                      <h3 className="text-xs font-medium text-muted">Genres</h3>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {story.genres.map((genre) => (
                          <Link
                            key={genre}
                            href={`/explore?genre=${encodeURIComponent(genre)}`}
                            className="inline-flex items-center rounded-md border border-border-subtle bg-bg/50 px-2.5 py-1 text-[13px] font-medium text-ink/90 transition-colors duration-150 hover:border-accent/45 hover:bg-elevated/70 hover:text-accent"
                          >
                            {genre}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {uniqueMoods.length > 0 && (
                    <div className="py-4">
                      <h3 className="text-xs font-medium text-muted">Collections</h3>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {uniqueMoods.map((mood) => (
                          <Link
                            key={mood}
                            href={`/explore?mood=${mood}`}
                            className="inline-flex items-center rounded-md border border-accent/25 bg-accent/[0.08] px-2.5 py-1 text-[13px] font-medium text-accent transition-colors duration-150 hover:border-accent/50 hover:bg-accent/[0.15]"
                          >
                            {MOOD_META[mood].shortLabel}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {safeLinks.length > 0 && (
                    <div className="py-4">
                      <h3 id="links-heading" className="text-xs font-medium text-muted">
                        Official links
                      </h3>
                      <ul className="mt-2.5 flex flex-wrap gap-2">
                        {safeLinks.map((link) => (
                          <li key={`${link.label}-${link.url}`}>
                            <a
                              href={link.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group inline-flex items-center gap-2 rounded-md border border-border-subtle bg-bg/50 px-3 py-1.5 text-[13px] font-medium text-ink transition-colors duration-150 hover:border-accent/45 hover:bg-elevated/70 hover:text-accent"
                            >
                              <span>{cleanOfficialLinkLabel(link.label)}</span>
                              <ExternalLinkIcon
                                className="h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-accent"
                                aria-hidden="true"
                              />
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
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
              className={`no-scrollbar flex items-start gap-4 overflow-x-auto pb-2 pt-1 select-none focus:outline-none sm:gap-5 [&_a]:[-webkit-user-drag:none] [&_img]:[-webkit-user-drag:none] [@media(pointer:coarse)]:snap-x [@media(pointer:coarse)]:snap-proximity ${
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
                    href={storyPath(rel)}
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
                    <p className="mt-2 truncate text-[11px] font-medium text-accent">
                      {seasonById.has(rel.id) ? seasonEntryLabel(seasonById.get(rel.id)!) : rel.relationLabel}
                    </p>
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
