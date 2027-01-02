'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Play } from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { findAnimeMangaCheckpoint, type AnimeMangaCheckpoint } from '@/data/animeMangaCheckpoints';
import { matchLiveCheckpointForAnime } from '@/lib/api/mangaUpdates';
import { baseTitleKey } from '@/lib/catalog/classification';
import { useShelf } from '@/lib/store/shelfStore';
import type {
  AnimeSeasonEntry,
  LiveAnimeCheckpoint,
  MediaType,
  StoryBridge,
  StoryItem,
  StoryRelation,
} from '@/types/story';

const WATCHABLE_TYPES = new Set<MediaType>(['movie', 'tv', 'anime']);

function isWatchableMedia(type: MediaType): boolean {
  return WATCHABLE_TYPES.has(type);
}

const MEDIA_DISPLAY: Record<MediaType, string> = {
  movie: 'Film',
  tv: 'TV Series',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

export interface CrossMediaEntry {
  id: string;
  targetId: string;
  targetTitle: string;
  targetMediaType: MediaType;
  targetCover: string | null;
  targetStatus?: StoryItem['status'];
  seasonLabel?: string | null;
  fromCheckpoint?: string | null;
  toCheckpoint?: string | null;
  note?: string | null;
  verifiedChapter?: number | null;
}

function extractVerifiedChapter(toCheckpoint?: string | null): number | null {
  if (!toCheckpoint) return null;
  const match = toCheckpoint.match(/\b(?:Chapter|Ch\.)\s+(\d+)\b/i);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function resolveAnimeCheckpoint(
  target: {
    id: string;
    title: string;
    nativeTitle?: string | null;
    mediaType: MediaType;
    totalUnits?: number | null;
    animeSeasonNumber?: number | null;
    animeFormat?: string | null;
  },
  animeSeasons: AnimeSeasonEntry[],
  liveCheckpoints: LiveAnimeCheckpoint[]
): AnimeMangaCheckpoint | null {
  const staticCp = findAnimeMangaCheckpoint(target);
  if (staticCp) return staticCp;

  const liveCp = matchLiveCheckpointForAnime(liveCheckpoints, target, animeSeasons);
  if (!liveCp) return null;

  return {
    titles: [],
    seasonLabel: liveCp.seasonLabel,
    isMovie: liveCp.isMovie,
    episodes: typeof target.totalUnits === 'number' && target.totalUnits > 0 ? target.totalUnits : undefined,
    endsAtChapter: liveCp.endsAtChapter,
    continueChapter: liveCp.continueChapter,
    endsAtVolume: liveCp.endsAtVolume ?? null,
    continueVolume: liveCp.continueVolume ?? null,
  };
}

function formatCheckpointSummary(cp: AnimeMangaCheckpoint, targetMediaType: MediaType, isNovel = false) {
  const isVolumeOnly = cp.endsAtChapter <= 0 && Boolean(cp.endsAtVolume && cp.endsAtVolume > 0);
  const endText = isVolumeOnly ? `Ends at Vol. ${cp.endsAtVolume}` : `Ends at Ch. ${cp.endsAtChapter}`;
  const fromCheckpoint = cp.isMovie
    ? `${cp.seasonLabel} · ${endText}`
    : `Anime ${cp.seasonLabel}${cp.episodes ? ` (Ep ${cp.episodes})` : ''} · ${endText}`;
  const targetLabel = isNovel ? 'Light Novel' : MEDIA_DISPLAY[targetMediaType];
  const toCheckpoint = isVolumeOnly
    ? `Continue at ${targetLabel} Volume ${cp.continueVolume ?? (cp.endsAtVolume! + 1)}`
    : `Continue at ${targetLabel} Chapter ${cp.continueChapter}`;
  const verifiedChapter = isVolumeOnly ? null : cp.continueChapter;
  return { fromCheckpoint, toCheckpoint, verifiedChapter };
}

export function buildCrossMediaEntries(params: {
  story: StoryItem;
  bridges: Array<StoryBridge & { targetStory: StoryItem }>;
  siblings: StoryItem[];
  relations: StoryRelation[];
  animeSeasons?: AnimeSeasonEntry[];
  liveCheckpoints?: LiveAnimeCheckpoint[];
}): CrossMediaEntry[] {
  const { story, bridges, siblings, relations, animeSeasons = [], liveCheckpoints = [] } = params;
  const sourceWatchable = isWatchableMedia(story.mediaType);
  const seenTargetIds = new Set<string>([story.id]);
  const seenTitleKeys = new Set<string>();
  const seenMalIds = new Set<number>();
  const out: CrossMediaEntry[] = [];

  const registerSeen = (id: string, title: string, mediaType: MediaType, malId?: number | null) => {
    seenTargetIds.add(id);
    const key = baseTitleKey(title);
    if (key) seenTitleKeys.add(`${key}:${mediaType}`);
    if (typeof malId === 'number' && malId > 0) seenMalIds.add(malId);
  };

  const isDuplicate = (id: string, title: string, mediaType: MediaType, malId?: number | null) => {
    if (seenTargetIds.has(id)) return true;
    if (typeof malId === 'number' && malId > 0 && seenMalIds.has(malId)) return true;
    const key = baseTitleKey(title);
    return Boolean(key && seenTitleKeys.has(`${key}:${mediaType}`));
  };

  for (const b of bridges) {
    if (isDuplicate(b.targetStory.id, b.targetStory.title, b.targetStory.mediaType, b.targetStory.malId)) continue;
    registerSeen(b.targetStory.id, b.targetStory.title, b.targetStory.mediaType, b.targetStory.malId);
    const seasonMatch = b.fromCheckpoint.match(/\bSeason\s+\d+/i);
    out.push({
      id: b.id,
      targetId: b.targetStory.id,
      targetTitle: b.targetStory.title,
      targetMediaType: b.targetStory.mediaType,
      targetCover: b.targetStory.coverImage,
      targetStatus: b.targetStory.status,
      seasonLabel: seasonMatch ? seasonMatch[0] : null,
      fromCheckpoint: b.fromCheckpoint,
      toCheckpoint: b.toCheckpoint,
      note: b.note,
      verifiedChapter: extractVerifiedChapter(b.toCheckpoint),
    });
  }

  for (const sib of siblings) {
    if (isWatchableMedia(sib.mediaType) === sourceWatchable) continue;
    if (isDuplicate(sib.id, sib.title, sib.mediaType, sib.malId)) continue;
    registerSeen(sib.id, sib.title, sib.mediaType, sib.malId);

    if (story.mediaType === 'anime' && (sib.mediaType === 'manga' || sib.mediaType === 'manhwa')) {
      const checkpoint = resolveAnimeCheckpoint(story, animeSeasons, liveCheckpoints);
      if (checkpoint) {
        const formatted = formatCheckpointSummary(checkpoint, sib.mediaType);
        out.push({
          id: `sib-${sib.id}-${checkpoint.seasonLabel}`,
          targetId: sib.id,
          targetTitle: sib.title,
          targetMediaType: sib.mediaType,
          targetCover: sib.coverImage,
          targetStatus: sib.status,
          seasonLabel: checkpoint.seasonLabel,
          fromCheckpoint: formatted.fromCheckpoint,
          toCheckpoint: formatted.toCheckpoint,
          verifiedChapter: formatted.verifiedChapter,
        });
        continue;
      }
    }

    out.push({
      id: `sib-${sib.id}`,
      targetId: sib.id,
      targetTitle: sib.title,
      targetMediaType: sib.mediaType,
      targetCover: sib.coverImage,
      targetStatus: sib.status,
      fromCheckpoint: MEDIA_DISPLAY[story.mediaType],
      toCheckpoint: MEDIA_DISPLAY[sib.mediaType],
    });
  }

  let appliedPrimaryAnimeCheckpoint = false;

  for (const rel of relations) {
    if (isWatchableMedia(rel.mediaType) === sourceWatchable) continue;
    if (isDuplicate(rel.id, rel.title, rel.mediaType)) continue;
    registerSeen(rel.id, rel.title, rel.mediaType);

    if (story.mediaType === 'anime' && (rel.mediaType === 'manga' || rel.mediaType === 'manhwa') && !appliedPrimaryAnimeCheckpoint) {
      const checkpoint = resolveAnimeCheckpoint(story, animeSeasons, liveCheckpoints);
      if (checkpoint) {
        appliedPrimaryAnimeCheckpoint = true;
        const isNovel = rel.sourceFormat === 'NOVEL';
        const emittedSeasons = new Set<string>([checkpoint.seasonLabel]);
        const primaryFormatted = formatCheckpointSummary(checkpoint, rel.mediaType, isNovel);
        out.push({
          id: `rel-${rel.id}-${checkpoint.seasonLabel}`,
          targetId: rel.id,
          targetTitle: rel.title,
          targetMediaType: rel.mediaType,
          targetCover: rel.coverImage,
          seasonLabel: checkpoint.seasonLabel,
          fromCheckpoint: primaryFormatted.fromCheckpoint,
          toCheckpoint: primaryFormatted.toCheckpoint,
          verifiedChapter: primaryFormatted.verifiedChapter,
        });
        for (const seasonItem of animeSeasons) {
          if (seasonItem.id === story.id) continue;
          const seasonCp = resolveAnimeCheckpoint(
            {
              id: seasonItem.id,
              title: seasonItem.title,
              mediaType: 'anime',
              totalUnits: null,
              animeSeasonNumber: seasonItem.season,
              animeFormat: seasonItem.format,
            },
            animeSeasons,
            liveCheckpoints
          );
          if (!seasonCp || emittedSeasons.has(seasonCp.seasonLabel)) continue;
          emittedSeasons.add(seasonCp.seasonLabel);
          const seasonFormatted = formatCheckpointSummary(seasonCp, rel.mediaType, isNovel);
          out.push({
            id: `rel-${rel.id}-${seasonCp.seasonLabel}`,
            targetId: rel.id,
            targetTitle: rel.title,
            targetMediaType: rel.mediaType,
            targetCover: rel.coverImage,
            seasonLabel: seasonCp.seasonLabel,
            fromCheckpoint: seasonFormatted.fromCheckpoint,
            toCheckpoint: seasonFormatted.toCheckpoint,
            verifiedChapter: seasonFormatted.verifiedChapter,
          });
        }
        continue;
      }
    } else if ((story.mediaType === 'manga' || story.mediaType === 'manhwa') && rel.mediaType === 'anime') {
      const checkpoint = resolveAnimeCheckpoint(
        {
          id: rel.id,
          title: rel.title,
          mediaType: rel.mediaType,
          totalUnits: rel.totalUnits,
          animeSeasonNumber: rel.animeSeasonNumber,
          animeFormat: rel.animeFormat,
        },
        animeSeasons,
        liveCheckpoints
      );
      if (checkpoint) {
        const isVolOnly = checkpoint.endsAtChapter <= 0 && Boolean(checkpoint.endsAtVolume && checkpoint.endsAtVolume > 0);
        out.push({
          id: `rel-${rel.id}`,
          targetId: rel.id,
          targetTitle: rel.title,
          targetMediaType: rel.mediaType,
          targetCover: rel.coverImage,
          seasonLabel: checkpoint.seasonLabel,
          fromCheckpoint: isVolOnly
            ? `Adapts through Volume ${checkpoint.endsAtVolume}`
            : `Adapts through Chapter ${checkpoint.endsAtChapter}`,
          toCheckpoint: checkpoint.isMovie
            ? checkpoint.seasonLabel
            : `Anime ${checkpoint.seasonLabel}${checkpoint.episodes ? ` (${checkpoint.episodes} eps)` : ''}`,
        });
        continue;
      }
    }

    out.push({
      id: `rel-${rel.id}`,
      targetId: rel.id,
      targetTitle: rel.title,
      targetMediaType: rel.mediaType,
      targetCover: rel.coverImage,
      fromCheckpoint: MEDIA_DISPLAY[story.mediaType],
      toCheckpoint: `${rel.relationLabel} · ${MEDIA_DISPLAY[rel.mediaType]}`,
    });
  }

  return out;
}

export function getEpisodeContinuation(entries: CrossMediaEntry[], season: number, episode: number) {
  const sources = entries.filter((entry) => entry.targetMediaType === 'manga' || entry.targetMediaType === 'manhwa');
  const exact = sources.find((entry) => {
    const checkpoint = entry.fromCheckpoint?.match(/\bSeason\s+(\d+)\s*\(\s*(?:Ep\.?|Episode)\s+(\d+)\s*\)/i);
    return checkpoint && Number(checkpoint[1]) === season && Number(checkpoint[2]) === episode && entry.verifiedChapter;
  });
  return { source: exact ?? sources[0], chapter: exact?.verifiedChapter ?? null };
}

export function WatchContinuation({ entries, season, episode }: {
  entries: CrossMediaEntry[];
  season: number;
  episode: number;
}) {
  const { source, chapter } = getEpisodeContinuation(entries, season, episode);
  if (!source) return null;
  const href = `/story/${source.targetId}?open=1${chapter ? `&chapter=${chapter}` : ''}`;
  return (
    <section aria-label="From Screen to Page" className="watch-continuation space-y-3">
      <h2 className="font-display text-xl font-semibold tracking-tight text-ink">From Screen to Page</h2>
      <div className="flex items-start gap-3.5">
        <Link href={href} className="aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-md bg-surface sm:w-16">
          <SafeCoverImage src={source.targetCover} alt="" mediaType={source.targetMediaType}
            variant="thumbnail" className="h-full w-full object-cover" />
        </Link>
        <div className="min-w-0 space-y-1.5">
          <p className="font-display text-lg font-semibold text-ink">{source.targetTitle}</p>
          {chapter && <p className="text-xs text-muted">Season {season} · Episode {episode} → Chapter {chapter}</p>}
          <Link href={href} className={buttonClasses({ size: 'sm', variant: 'secondary', className: 'pk-touch-target whitespace-nowrap' })}>
          <BookOpen size={15} className="shrink-0" aria-hidden="true" />
          {chapter ? `Read chapter ${chapter}` : `Read original ${source.targetMediaType}`}
          </Link>
        </div>
      </div>
    </section>
  );
}
export function CrossMediaContinuation({
  story,
  entries,
}: {
  story: StoryItem;
  entries: CrossMediaEntry[];
}) {
  const { getEntry, mounted } = useShelf();
  const seasonOptions = useMemo(() => {
    const unique = Array.from(
      new Set(entries.map((e) => e.seasonLabel).filter((s): s is string => Boolean(s)))
    );
    return unique;
  }, [entries]);

  const currentSeasonDefault = useMemo(() => {
    if (seasonOptions.length <= 1) return 'ALL';
    return seasonOptions[0] ?? 'ALL';
  }, [seasonOptions]);

  const [selectedSeason, setSelectedSeason] = useState<string>(currentSeasonDefault);
  const [showAllExtras, setShowAllExtras] = useState(false);

  const activeSeason =
    selectedSeason === 'ALL' || seasonOptions.includes(selectedSeason)
      ? selectedSeason
      : currentSeasonDefault;

  const prioritizedEntries = useMemo(() => {
    const storyBase = baseTitleKey(story.title);
    return [...entries].sort((a, b) => {
      const aVerified = a.verifiedChapter || a.fromCheckpoint?.includes('Ends at') ? 1 : 0;
      const bVerified = b.verifiedChapter || b.fromCheckpoint?.includes('Ends at') ? 1 : 0;
      if (aVerified !== bVerified) return bVerified - aVerified;
      const aExact = baseTitleKey(a.targetTitle) === storyBase ? 1 : 0;
      const bExact = baseTitleKey(b.targetTitle) === storyBase ? 1 : 0;
      return bExact - aExact;
    });
  }, [entries, story.title]);

  const filteredBySeason = useMemo(() => {
    if (activeSeason === 'ALL' || seasonOptions.length <= 1) return prioritizedEntries;
    return prioritizedEntries.filter((e) => e.seasonLabel === activeSeason);
  }, [prioritizedEntries, activeSeason, seasonOptions.length]);

  if (!entries.length) return null;

  const sourceWatchable = isWatchableMedia(story.mediaType);
  const heading = sourceWatchable ? 'From Screen to Page' : 'From Page to Screen';

  const sourceEntry = mounted ? getEntry(story.id) : undefined;
  const visibleEntries = showAllExtras ? filteredBySeason : filteredBySeason.slice(0, 1);
  const hiddenCount = Math.max(0, filteredBySeason.length - visibleEntries.length);

  return (
    <section aria-labelledby="cross-media-heading" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2
          id="cross-media-heading"
          className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl"
        >
          {heading}
        </h2>

        <div className="flex items-center gap-3">
          {seasonOptions.length > 1 && (
            <Select
              aria-label="Select adaptation season"
              size="sm"
              value={activeSeason}
              onValueChange={setSelectedSeason}
              options={[
                ...seasonOptions.map((s) => ({ value: s, label: s })),
                { value: 'ALL', label: 'All seasons' },
              ]}
            />
          )}
          {filteredBySeason.length > 1 && (
            <button
              type="button"
              onClick={() => setShowAllExtras((v) => !v)}
              className="text-xs font-medium text-muted transition-colors hover:text-accent"
            >
              {showAllExtras ? 'Show less' : `+${hiddenCount} more`}
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {visibleEntries.map((item) => {
          const targetWatchable = isWatchableMedia(item.targetMediaType);
          const targetEntry = mounted ? getEntry(item.targetId) : undefined;
          const targetDetailsHref = `/story/${item.targetId}`;
          const targetOpenHref = `/story/${item.targetId}?open=1`;

          let ctaLabel = targetWatchable
            ? 'Watch adaptation'
            : `Explore ${item.targetMediaType}`;
          let ctaHref = targetDetailsHref;
          let isPrimaryCta = false;

          if (targetEntry && targetEntry.progress > 0 && targetEntry.status !== 'completed') {
            ctaLabel = targetWatchable
              ? item.targetMediaType === 'movie'
                ? 'Resume movie'
                : `Continue episode ${targetEntry.progress}`
              : `Continue chapter ${targetEntry.progress}`;
            ctaHref = targetOpenHref;
            isPrimaryCta = true;
          } else if (
            !targetWatchable &&
            item.verifiedChapter &&
            item.targetStatus !== 'upcoming' &&
            (sourceEntry?.status === 'completed' ||
              item.fromCheckpoint?.startsWith('Anime') ||
              item.fromCheckpoint?.includes('Ends at Ch.'))
          ) {
            ctaLabel = `Read chapter ${item.verifiedChapter}`;
            ctaHref = `${targetOpenHref}&chapter=${item.verifiedChapter}`;
            isPrimaryCta = true;
          } else if (targetWatchable && item.targetStatus !== 'upcoming') {
            ctaHref = targetOpenHref;
          }

          const Icon = targetWatchable ? Play : BookOpen;

          return (
            <div
              key={item.id}
              className="flex flex-col gap-4 py-1 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex min-w-0 items-center gap-4">
                <div className="flex shrink-0 items-center -space-x-3 py-0.5 pl-1">
                  <div className="relative aspect-[2/3] w-11 -rotate-3 overflow-hidden rounded-md bg-bg shadow-[0_6px_16px_-6px_rgba(0,0,0,0.45)] ring-1 ring-inset ring-[var(--overlay-ink)]/10 sm:w-12">
                    <SafeCoverImage
                      src={story.coverImage}
                      alt={story.title}
                      mediaType={story.mediaType}
                      variant="thumbnail"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <Link
                    href={targetDetailsHref}
                    className="relative z-10 aspect-[2/3] w-11 rotate-2 overflow-hidden rounded-md bg-bg shadow-[0_10px_24px_-8px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-[var(--overlay-ink)]/15 transition-transform duration-200 hover:rotate-0 hover:scale-105 sm:w-12"
                  >
                    <SafeCoverImage
                      src={item.targetCover}
                      alt={item.targetTitle}
                      mediaType={item.targetMediaType}
                      variant="thumbnail"
                      className="h-full w-full object-cover"
                    />
                  </Link>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <Link
                    href={targetDetailsHref}
                    className="block truncate font-display text-[17px] font-semibold leading-snug text-ink transition-colors duration-150 hover:text-accent"
                  >
                    {item.targetTitle}
                  </Link>
                  {(item.fromCheckpoint || item.toCheckpoint) && (
                    <p className="text-xs leading-relaxed text-muted">
                      {item.fromCheckpoint && <span>{item.fromCheckpoint}</span>}
                      {item.fromCheckpoint && item.toCheckpoint && (
                        <span className="mx-1.5 text-accent">→</span>
                      )}
                      {item.toCheckpoint && (
                        !targetWatchable && item.verifiedChapter && item.targetStatus !== 'upcoming' ? (
                          <Link
                            href={`${targetOpenHref}&chapter=${item.verifiedChapter}`}
                            className="font-medium text-ink underline-offset-4 transition-colors hover:text-accent hover:underline"
                          >
                            {item.toCheckpoint}
                          </Link>
                        ) : (
                          <span className="font-medium text-ink/90">{item.toCheckpoint}</span>
                        )
                      )}
                    </p>
                  )}
                  {item.note && (
                    <p className="line-clamp-2 max-w-xl text-xs leading-relaxed text-muted">
                      {item.note}
                    </p>
                  )}
                </div>
              </div>

              <div className="shrink-0">
                <Link
                  href={ctaHref}
                  className={
                    isPrimaryCta
                      ? 'inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-5 text-xs font-semibold text-accent-ink transition-colors duration-150 hover:bg-accent-hover sm:w-auto'
                      : 'inline-flex h-9 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface/65 px-5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent/60 hover:text-accent sm:w-auto'
                  }
                >
                  <Icon size={13.5} aria-hidden="true" />
                  <span>{ctaLabel}</span>
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
