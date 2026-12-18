'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BookOpen, Play } from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { useDragScroll } from '@/lib/hooks/useDragScroll';
import { useShelf } from '@/lib/store/shelfStore';
import type { MediaType, StoryBridge, StoryItem, StoryRelation } from '@/types/story';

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
  const match = toCheckpoint.match(/\bChapter\s+(\d+)\b/i);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isInteger(num) && num > 0 ? num : null;
}

export function buildCrossMediaEntries(params: {
  story: StoryItem;
  bridges: Array<StoryBridge & { targetStory: StoryItem }>;
  siblings: StoryItem[];
  relations: StoryRelation[];
}): CrossMediaEntry[] {
  const { story, bridges, siblings, relations } = params;
  const sourceWatchable = isWatchableMedia(story.mediaType);
  const seenTargetIds = new Set<string>([story.id]);
  const out: CrossMediaEntry[] = [];

  for (const b of bridges) {
    if (seenTargetIds.has(b.targetStory.id)) continue;
    seenTargetIds.add(b.targetStory.id);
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
    if (seenTargetIds.has(sib.id)) continue;
    if (isWatchableMedia(sib.mediaType) === sourceWatchable) continue;
    seenTargetIds.add(sib.id);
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

  for (const rel of relations) {
    if (seenTargetIds.has(rel.id)) continue;
    if (isWatchableMedia(rel.mediaType) === sourceWatchable) continue;
    seenTargetIds.add(rel.id);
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

export function CrossMediaContinuation({
  story,
  entries,
}: {
  story: StoryItem;
  entries: CrossMediaEntry[];
}) {
  const { getEntry, mounted } = useShelf();
  const [selectedSeason, setSelectedSeason] = useState<string>('ALL');
  const { rail, dragging, dragProps } = useDragScroll();

  const seasonOptions = useMemo(() => {
    const unique = Array.from(
      new Set(entries.map((e) => e.seasonLabel).filter((s): s is string => Boolean(s)))
    );
    return unique;
  }, [entries]);

  const visibleEntries = useMemo(() => {
    if (selectedSeason === 'ALL' || seasonOptions.length <= 1) return entries;
    return entries.filter((e) => e.seasonLabel === selectedSeason);
  }, [entries, selectedSeason, seasonOptions.length]);

  if (!entries.length) return null;

  const sourceWatchable = isWatchableMedia(story.mediaType);
  const heading = sourceWatchable ? 'From Screen to Page' : 'From Page to Screen';
  const primaryTargetType = entries[0]?.targetMediaType;
  const subheading = sourceWatchable
    ? story.mediaType === 'anime'
      ? `Continue in the original ${primaryTargetType}`
      : `Explore the original ${primaryTargetType}`
    : `Watch the ${primaryTargetType === 'movie' ? 'film' : primaryTargetType} adaptation`;

  const sourceEntry = mounted ? getEntry(story.id) : undefined;
  const isMultiple = visibleEntries.length > 1;

  return (
    <section aria-labelledby="cross-media-heading" className="space-y-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2
            id="cross-media-heading"
            className="font-display text-xl font-semibold tracking-tight text-ink"
          >
            {heading}
          </h2>
          <p className="mt-0.5 text-xs text-muted">{subheading}</p>
        </div>

        {seasonOptions.length > 1 && (
          <select
            aria-label="Select adaptation season"
            value={selectedSeason}
            onChange={(e) => setSelectedSeason(e.target.value)}
            className="min-h-8 rounded-lg border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink focus:border-accent focus:outline-none"
          >
            <option value="ALL">All seasons</option>
            {seasonOptions.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}
      </div>

      <div
        ref={isMultiple ? rail : undefined}
        {...(isMultiple ? dragProps : {})}
        className={
          isMultiple
            ? `no-scrollbar flex gap-4 overflow-x-auto pb-1 select-none [&_a]:[-webkit-user-drag:none] [&_img]:[-webkit-user-drag:none] [@media(pointer:coarse)]:snap-x [@media(pointer:coarse)]:snap-proximity ${
                dragging ? 'cursor-grabbing' : 'cursor-grab'
              }`
            : 'space-y-3'
        }
      >
        {visibleEntries.map((item) => {
          const targetWatchable = isWatchableMedia(item.targetMediaType);
          const targetEntry = mounted ? getEntry(item.targetId) : undefined;
          const targetDetailsHref = `/story/${item.targetId}`;
          const targetOpenHref = `/story/${item.targetId}?open=1`;

          let ctaLabel = targetWatchable
            ? 'Watch adaptation'
            : `Explore original ${item.targetMediaType}`;
          let ctaHref = targetDetailsHref;

          if (targetEntry && targetEntry.progress > 0 && targetEntry.status !== 'completed') {
            ctaLabel = targetWatchable
              ? item.targetMediaType === 'movie'
                ? 'Resume movie'
                : `Continue episode ${targetEntry.progress}`
              : `Continue chapter ${targetEntry.progress}`;
            ctaHref = targetOpenHref;
          } else if (
            !targetWatchable &&
            item.verifiedChapter &&
            item.targetStatus !== 'upcoming' &&
            (sourceEntry?.status === 'completed' || item.fromCheckpoint?.startsWith('Anime'))
          ) {
            ctaLabel = `Read chapter ${item.verifiedChapter}`;
            ctaHref = targetOpenHref;
          } else if (targetWatchable && item.targetStatus !== 'upcoming') {
            ctaHref = targetOpenHref;
          }

          const Icon = targetWatchable ? Play : BookOpen;

          return (
            <div
              key={item.id}
              className={`flex flex-col gap-4 rounded-xl border border-border bg-surface/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5 ${
                isMultiple ? 'w-[88%] max-w-2xl shrink-0 snap-start sm:w-[78%]' : 'w-full'
              }`}
            >
              <div className="flex min-w-0 items-center gap-4">
                <div className="flex shrink-0 items-center gap-2">
                  <div className="aspect-[2/3] w-12 overflow-hidden rounded-lg bg-bg shadow-sm sm:w-14">
                    <SafeCoverImage
                      src={story.coverImage}
                      alt={story.title}
                      mediaType={story.mediaType}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                  <Link
                    href={targetDetailsHref}
                    className="aspect-[2/3] w-12 overflow-hidden rounded-lg bg-bg shadow-cozy transition-opacity duration-150 hover:opacity-90 sm:w-14"
                  >
                    <SafeCoverImage
                      src={item.targetCover}
                      alt={item.targetTitle}
                      mediaType={item.targetMediaType}
                      className="h-full w-full object-cover"
                    />
                  </Link>
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <Link
                    href={targetDetailsHref}
                    className="block truncate font-display text-base font-semibold text-ink transition-colors duration-150 hover:text-accent"
                  >
                    {item.targetTitle}
                  </Link>
                  {(item.fromCheckpoint || item.toCheckpoint) && (
                    <p className="text-xs text-muted">
                      {item.fromCheckpoint && <span>{item.fromCheckpoint}</span>}
                      {item.fromCheckpoint && item.toCheckpoint && (
                        <span className="mx-1.5 text-accent">→</span>
                      )}
                      {item.toCheckpoint && (
                        <span className="font-medium text-ink">{item.toCheckpoint}</span>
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
                  className={buttonClasses({ className: 'min-h-10 w-full px-4 text-xs sm:w-auto' })}
                >
                  <Icon size={14} aria-hidden="true" />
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
