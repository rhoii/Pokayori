'use client';

import React from 'react';
import Link from 'next/link';
import { Play } from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import type { ReadingAdaptation } from '@/types/story';

export function getAnimeForChapter(anime: ReadingAdaptation[], chapter?: string | null) {
  const exact = chapter ? anime.find((entry) => {
    const match = entry.fromCheckpoint?.match(/\b(?:Chapter|Ch\.)\s+(\d+(?:\.\d+)?)\b/i);
    return match && Number(match[1]) === Number(chapter) &&
      /\bEpisode\s+\d+\b|\bEp\.?\s+\d+\b/i.test(entry.toCheckpoint ?? '');
  }) : undefined;
  return { anime: exact ?? anime[0], checkpoint: exact?.toCheckpoint ?? null };
}

export function ReadingContinuation({ entries, chapter }: { entries: ReadingAdaptation[]; chapter?: string | null }) {
  const { anime, checkpoint } = getAnimeForChapter(entries, chapter);
  if (!anime) return null;
  return (
    <section aria-label="From Page to Screen" className="mx-auto mt-4 w-full max-w-lg border-t border-border-subtle/70 px-5 pt-5 pb-2">
      <div className="flex items-center gap-4">
        <SafeCoverImage src={anime.targetCover} alt="" mediaType="anime" variant="thumbnail"
          className="aspect-[2/3] w-14 shrink-0 rounded-md object-cover" />
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-muted">From Page to Screen</h2>
          <p className="truncate font-display text-lg font-semibold leading-snug text-ink">{anime.targetTitle}</p>
          {checkpoint && <p className="text-xs text-muted">{checkpoint}</p>}
        </div>
        <Link href={`/story/${anime.targetId}?open=1`}
          className="pk-touch-target inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-xs font-medium text-accent transition-colors hover:border-accent/50 hover:bg-elevated">
          <Play size={14} aria-hidden="true" /> View anime
        </Link>
      </div>
    </section>
  );
}
