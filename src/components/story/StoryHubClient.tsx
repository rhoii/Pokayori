'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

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
  Play,
  Star,
  X,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { buttonClasses } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Select } from '@/components/ui/Select';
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
import type { StoryDetailPayload } from '@/types/story';
import { formatUnitText, sanitizeExternalUrl } from '@/lib/utils/sanitize';
import { resolveArtworkUrl } from '@/lib/utils/artwork';
import { useShelf } from '@/lib/store/shelfStore';
import { setAmbientBackdrop } from '@/lib/store/ambientBackdrop';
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
    mounted,
    syncTotals,
  } = useShelf();

  const [expandedSynopsis, setExpandedSynopsis] = useState(false);
  const [synopsisOpen, setSynopsisOpen] = useState(false);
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
    const isReadingStory = story.mediaType === 'manga' || story.mediaType === 'manhwa';
    const src = isReadingStory
      ? story.coverImage || story.bannerImage
      : story.bannerImage || story.coverImage;
    setAmbientBackdrop(src || null);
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

  const mediaFormatLabel =
    story.mediaType === 'movie'
      ? 'Film'
      : story.mediaType === 'tv'
        ? 'Series'
        : story.mediaType === 'anime'
          ? 'Anime'
          : story.mediaType === 'manhwa'
            ? 'Manhwa'
            : 'Manga';

  const metadataParts = [
    story.totalUnits ? formatUnitText(story.totalUnits, story.unitLabel) : null,
    story.status === 'unknown' || (story.mediaType === 'movie' && story.status === 'completed')
      ? null
      : STATUS_DISPLAY[story.status] ?? story.status,
  ].filter((part): part is string => Boolean(part));
  const metadata = metadataParts.join(' \u00b7 ');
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
  const hasDetailsBand =
    visibleDetailFields.length > 0 || story.genres.length > 0 || safeLinks.length > 0;

  if (mediaOpen && isWatchable) {
    return (
      <section aria-label="Watch" className="mx-auto w-full min-w-0 space-y-2.5">
        <Link href={detailsUrl} className="pk-touch-target inline-flex min-h-9 items-center gap-2 text-xs font-medium text-muted hover:text-accent"><ArrowLeft size={15} /> Story details</Link>
        <StoryPlayer key={story.id} story={story} onlineEnabled={onlineEnabled} authorizedEnabled={authorizedEnabled} movieTvFeedEnabled={movieTvFeedEnabled} relations={related} animeSeasons={animeSeasons}
          renderContinuation={story.mediaType === 'anime' ? (season, episode) => <WatchContinuation entries={buildCrossMediaEntries({ story, bridges, siblings: [], relations: allRelations.filter(r => ['SOURCE', 'ADAPTATION', 'PARENT'].includes(r.relationType) && (r.mediaType === 'manga' || r.mediaType === 'manhwa')), animeSeasons, liveCheckpoints: detail.liveCheckpoints })} season={season} episode={episode} /> : undefined}>
          {story.synopsis && <section aria-label={"About " + story.title} className="watch-about space-y-4">
            {(story.coverImage || story.bannerImage) && (
              <div aria-hidden="true" className="watch-about-backdrop">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    resolveArtworkUrl(story.coverImage || story.bannerImage, 'thumbnail') ??
                    story.coverImage ??
                    story.bannerImage ??
                    ''
                  }
                  alt=""
                  onError={(event) => { event.currentTarget.style.display = 'none'; }}
                />
              </div>
            )}
            <h2 className="font-display text-2xl font-semibold text-ink">About {story.title}</h2>
            <div className="flex items-start gap-4">
              {story.coverImage && (
                <div className="aspect-[2/3] w-20 shrink-0 overflow-hidden rounded-md bg-surface shadow-cozy-sm ring-1 ring-inset ring-[var(--overlay-ink)]/15 sm:w-24">
                  <SafeCoverImage src={story.coverImage} alt="" mediaType={story.mediaType} variant="thumbnail" className="h-full w-full object-cover" />
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className={"text-sm leading-relaxed text-ink/90 " + (expandedSynopsis ? "" : "line-clamp-4")}>{story.synopsis}</p>
                {story.genres.length > 0 && <p className="watch-about-genres">{story.genres.join(' · ')}</p>}
                {isLongSynopsis && <button type="button" onClick={() => setExpandedSynopsis(!expandedSynopsis)} className="pk-touch-target min-h-8 text-xs font-medium text-accent transition-colors hover:underline underline-offset-4">{expandedSynopsis ? "Show less" : "Read more"}</button>}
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
    <div className="space-y-10 sm:space-y-12">
      <div>
        <section
          aria-labelledby="story-title"
          className="story-hero relative left-1/2 -mt-8 w-screen -translate-x-1/2 isolate overflow-hidden md:-mt-7"
        >
          {isWatchable && story.bannerImage && (
            <div aria-hidden="true" className="story-hero-backdrop pointer-events-none absolute inset-0 -z-10 overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolveArtworkUrl(story.bannerImage, 'backdrop') ?? story.bannerImage}
                alt=""
                onError={(event) => { event.currentTarget.style.display = 'none'; }}
                className="h-full w-full object-cover object-[center_22%]"
              />
            </div>
          )}

          <div className="story-hero-inner mx-auto max-w-[var(--container-max)] px-[var(--page-gutter)]">
            <Link
              href="/explore"
              className="mb-5 inline-flex min-h-9 self-start items-center gap-2 text-sm font-medium text-muted transition-colors duration-150 hover:text-accent md:mb-0"
            >
              <ArrowLeft size={16} aria-hidden="true" /> Explore
            </Link>

            <div className="story-hero-layout">
            <div className="story-hero-cover">
              <div className="story-hero-cover-art aspect-[2/3] overflow-hidden">
                <SafeCoverImage src={story.coverImage} alt="" mediaType={story.mediaType} priority className="h-full w-full" />
              </div>
            </div>

            <div className="story-hero-copy min-w-0 space-y-5">
              <div className="min-w-0 space-y-2.5">
                <h1
                  id="story-title"
                  className="max-w-3xl break-words font-display text-[clamp(2rem,4vw,3.5rem)] font-medium leading-[1.12] tracking-tight text-ink"
                >
                  {story.title}
                </h1>

                {story.nativeTitle && story.nativeTitle !== story.title && (
                  <p className="break-words text-sm text-ink/70">{story.nativeTitle}</p>
                )}

                <div
                  className={`flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[13.5px] font-medium text-ink/90 ${
                    isWatchable && story.bannerImage
                      ? '[text-shadow:0_1px_10px_color-mix(in_srgb,var(--bg)_70%,transparent)]'
                      : ''
                  }`}
                >
                  {story.rating !== null && (
                    <>
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-accent">
                        <Star size={13} fill="currentColor" aria-hidden="true" />
                        {story.rating.toFixed(1)}
                      </span>
                      <span aria-hidden="true" className="opacity-45">·</span>
                    </>
                  )}
                  {story.year && (
                    <>
                      <span className="tabular-nums">{story.year}</span>
                      <span aria-hidden="true" className="opacity-45">·</span>
                    </>
                  )}
                  <span>{mediaFormatLabel}</span>
                  {metadataParts.map((part) => (
                    <React.Fragment key={part}>
                      <span aria-hidden="true" className="opacity-45">·</span>
                      <span className="tabular-nums">{part}</span>
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div className="max-w-2xl">
                <p className="line-clamp-3 whitespace-pre-line break-words text-sm leading-relaxed text-ink sm:text-[15px] sm:leading-relaxed">
                  {story.synopsis}
                </p>
                {isLongSynopsis && (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => setSynopsisOpen(true)}
                    className="mt-1 py-1 text-xs font-medium text-accent transition-colors duration-150 hover:underline sm:text-sm"
                  >
                    Read more
                  </button>
                )}
              </div>

              <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
                {story.status !== 'upcoming' && (
                  <Link
                    href={detailsUrl + '?open=1'}
                    className={buttonClasses({
                      className: 'h-11 w-full justify-center whitespace-nowrap rounded-full px-7 sm:w-auto',
                    })}
                  >
                    <ActionIcon size={15} className="shrink-0" aria-hidden="true" />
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
                      className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-accent/55 bg-surface px-5 text-sm font-medium text-accent shadow-cozy-sm transition-colors duration-150 hover:border-rose hover:bg-elevated hover:text-rose sm:flex-none"
                    >
                      <Check size={15} className="shrink-0" aria-hidden="true" />
                      <span>On Your Shelf</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label="Add to My Shelf"
                      onClick={() => {
                        upsertFromStory(story, 'plan_to');
                      }}
                      className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface px-5 text-sm font-medium text-ink shadow-cozy-sm transition-colors duration-150 hover:border-accent/60 hover:bg-elevated hover:text-accent sm:flex-none"
                    >
                      <Bookmark size={15} className="shrink-0" aria-hidden="true" />
                      <span>Add to My Shelf</span>
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
                    aria-pressed={isFavorite}
                    onClick={() => setIsFavorite(toggleFavoriteStory(story.id).isFavorite)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-muted shadow-cozy-sm transition-colors duration-150 hover:border-rose/60 hover:bg-elevated hover:text-rose aria-pressed:border-rose/55 aria-pressed:text-rose"
                  >
                    <Heart size={18} fill={isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
          </div>
        </section>
      </div>

      {(story.mediaType === 'manga' || story.mediaType === 'manhwa') && <ChapterBrowser key={story.id} story={story} />}
      {(hasDetailsBand || (story.castMembers && story.castMembers.length > 0) || (story.cast && story.cast.length > 0)) && (
      <section aria-label="Story details" className="space-y-6">
        {hasDetailsBand && (
          <div className="space-y-3.5">
            {(visibleDetailFields.length > 0 || safeLinks.length > 0) && (
              <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
                {visibleDetailFields.length > 0 && (
                  <dl className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1.5 text-sm">
                    {visibleDetailFields.map((field, idx) => (
                      <React.Fragment key={field.label}>
                        {idx > 0 && (
                          <span aria-hidden="true" className="text-border">·</span>
                        )}
                        <div className="inline-flex items-baseline gap-1.5">
                          <dt className="text-xs text-muted">{field.label}</dt>
                          <dd
                            className={`text-[13.5px] font-medium tabular-nums ${
                              field.accent ? 'text-accent' : 'text-ink'
                            }`}
                          >
                            {field.value}
                          </dd>
                        </div>
                      </React.Fragment>
                    ))}
                  </dl>
                )}

                {safeLinks.length > 0 && (
                  <ul aria-label="Official links" className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {safeLinks.map((link) => (
                      <li key={`${link.label}-${link.url}`}>
                        <a
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors duration-150 hover:text-accent"
                        >
                          <span>{cleanOfficialLinkLabel(link.label)}</span>
                          <ExternalLinkIcon
                            className="h-3.5 w-3.5 shrink-0 opacity-75 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:opacity-100"
                            aria-hidden="true"
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {story.genres.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {story.genres.map((genre) => (
                  <Link
                    key={genre}
                    href={`/explore?genre=${encodeURIComponent(genre)}`}
                    className="inline-flex items-center rounded-full border border-border-subtle/75 bg-surface/35 px-3 py-1 text-xs font-medium text-ink/85 transition-colors duration-150 hover:border-accent/50 hover:text-accent"
                  >
                    {genre}
                  </Link>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Cast with portraits + smooth scroll controls */}
        {((story.castMembers && story.castMembers.length > 0) || (story.cast && story.cast.length > 0)) && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-ink">Cast</h3>
              {(castEdges.canScrollLeft || castEdges.canScrollRight) && (
                <div className="hidden items-center gap-1.5 sm:flex">
                  <button
                    type="button"
                    aria-label="Scroll cast left"
                    disabled={!castEdges.canScrollLeft}
                    onClick={() => scrollCast(-1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface/60 text-muted transition-all hover:border-accent hover:text-accent active:scale-90 disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll cast right"
                    disabled={!castEdges.canScrollRight}
                    onClick={() => scrollCast(1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface/60 text-muted transition-all hover:border-accent hover:text-accent active:scale-90 disabled:opacity-35"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
            <div className="relative min-w-0">
              <div
                ref={castStripRef}
                {...castDragProps}
                className={`no-scrollbar flex gap-4 overflow-x-auto pb-1 pr-4 select-none [&_img]:[-webkit-user-drag:none] ${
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
                      <div className="aspect-[3/4] w-full overflow-hidden rounded-xl border border-border-subtle/70 bg-surface">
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
            </div>
          </div>
        )}
      </section>
      )}

      <CrossMediaContinuation story={story} entries={crossMediaEntries} />

      {!!related.length && (
        <section aria-labelledby="related-titles-heading" className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="related-titles-heading" className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl">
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
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface/60 text-muted transition-colors duration-150 hover:border-accent hover:text-accent disabled:opacity-35"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll related titles right"
                    disabled={!relEdges.canScrollRight}
                    onClick={() => scrollRel(1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface/60 text-muted transition-colors duration-150 hover:border-accent hover:text-accent disabled:opacity-35"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="story-recs-viewport relative min-w-0">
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
              className={`no-scrollbar story-recs-scroll overflow-x-auto select-none focus:outline-none [&_a]:[-webkit-user-drag:none] [&_img]:[-webkit-user-drag:none] [@media(pointer:coarse)]:snap-x [@media(pointer:coarse)]:snap-proximity ${
                relDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              <div className="story-recs-track">
              {filteredRelated.map((rel) => {
                const subMeta = [
                  rel.year,
                  rel.totalUnits ? `${rel.totalUnits} ${rel.unitLabel}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ');
                const rawBadge = seasonById.has(rel.id)
                  ? seasonEntryLabel(seasonById.get(rel.id)!)
                  : rel.relationLabel;
                const cleanBadge = rawBadge.split(/\s+[—–-]\s+/)[0].trim();
                const showBadge =
                  cleanBadge &&
                  cleanBadge.toLowerCase() !== rel.title.toLowerCase();

                return (
                  <Link
                    key={rel.id}
                    href={storyPath(rel)}
                    className="story-recs-card group relative shrink-0 snap-start"
                  >
                    <div
                      className={`story-recs-cover relative aspect-[2/3] overflow-hidden rounded-md bg-surface ${
                        relDragging ? 'is-dragging' : ''
                      }`}
                    >
                      <SafeCoverImage
                        src={rel.coverImage}
                        alt={rel.title}
                        mediaType={rel.mediaType}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="mt-4">
                      {showBadge && (
                        <p className="truncate text-[11px] font-medium text-accent/90">
                          {cleanBadge}
                        </p>
                      )}
                      <p className="mt-0.5 line-clamp-2 font-display text-[15px] font-semibold leading-snug text-ink transition-colors duration-150 group-hover:text-accent">
                        {rel.title}
                      </p>
                      {subMeta && <p className="mt-0.5 text-[11px] text-muted tabular-nums">{subMeta}</p>}
                    </div>
                  </Link>
                );
              })}
              </div>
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

      {synopsisOpen && typeof document !== 'undefined' && createPortal(
        <Modal
          open={synopsisOpen}
          onClose={() => setSynopsisOpen(false)}
          ariaLabel={`About ${story.title}`}
          placement="bottom-sm-center"
          maxWidthClass="max-w-[580px]"
          panelClassName="border-border/80 bg-elevated"
        >
          <div className="relative shrink-0 overflow-hidden">
            {(story.bannerImage || story.coverImage) && (
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    resolveArtworkUrl(story.bannerImage || story.coverImage, 'backdrop') ??
                    story.bannerImage ??
                    story.coverImage ??
                    ''
                  }
                  alt=""
                  className="h-full w-full scale-105 object-cover object-[center_25%] opacity-35"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, color-mix(in srgb, var(--elevated) 28%, transparent) 0%, color-mix(in srgb, var(--elevated) 82%, transparent) 68%, var(--elevated) 100%)',
                  }}
                />
              </div>
            )}

            <button
              type="button"
              aria-label="Close synopsis"
              onClick={() => setSynopsisOpen(false)}
              className="absolute right-4 top-4 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-border/75 bg-surface/90 text-muted backdrop-blur-sm transition-colors duration-150 hover:border-accent/60 hover:text-ink focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-accent/55"
            >
              <X size={15} aria-hidden="true" />
            </button>

            <div className="relative flex items-end gap-4 px-6 pb-4 pt-9 sm:px-7 sm:pt-11">
              {story.coverImage && (
                <div className="aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-md bg-surface shadow-[0_8px_20px_-6px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-[var(--overlay-ink)]/15 sm:w-16">
                  <SafeCoverImage
                    src={story.coverImage}
                    alt=""
                    mediaType={story.mediaType}
                    variant="thumbnail"
                    className="h-full w-full object-cover"
                  />
                </div>
              )}
              <div className="min-w-0 flex-1 pr-8">
                <h2 className="font-display text-xl font-semibold leading-tight tracking-tight text-ink sm:text-2xl">
                  {story.title}
                </h2>
                {story.nativeTitle && story.nativeTitle !== story.title && (
                  <p className="mt-0.5 truncate text-xs text-muted">{story.nativeTitle}</p>
                )}
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                  <span>{mediaFormatLabel}</span>
                  {story.year && (
                    <>
                      <span aria-hidden="true" className="opacity-45">·</span>
                      <span className="tabular-nums">{story.year}</span>
                    </>
                  )}
                  {story.rating !== null && (
                    <>
                      <span aria-hidden="true" className="opacity-45">·</span>
                      <span className="inline-flex items-center gap-1 font-medium tabular-nums text-accent">
                        <Star size={11} fill="currentColor" aria-hidden="true" />
                        {story.rating.toFixed(1)}
                      </span>
                    </>
                  )}
                  {metadata && (
                    <>
                      <span aria-hidden="true" className="opacity-45">·</span>
                      <span>{metadata}</span>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-2 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin] sm:px-7 sm:pb-7">
            <div className="space-y-3.5 text-[14.5px] leading-[1.82] text-ink/90 sm:text-[15px]">
              {(story.synopsis ?? '')
                .replace(/\s*\(Source:[^)]*\)\s*$/i, '')
                .trim()
                .split(/\n{2,}/)
                .filter(Boolean)
                .map((paragraph, index) => (
                  <p key={index} className="whitespace-pre-line break-words">
                    {paragraph.trim()}
                  </p>
                ))}
            </div>

            {story.genres.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center gap-1.5 pt-2">
                {story.genres.slice(0, 6).map((genre) => (
                  <span
                    key={genre}
                    className="inline-flex items-center rounded-full border border-border-subtle/75 bg-surface/65 px-2.5 py-0.5 text-[11px] font-medium text-muted"
                  >
                    {genre}
                  </span>
                ))}
              </div>
            )}
          </div>
        </Modal>,
        document.body
      )}
    </div>
  );
}
