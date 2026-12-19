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
    <section aria-label="From Page to Screen" className="mx-auto w-full max-w-2xl space-y-3 px-4 py-6">
      <h2 className="font-display text-xl font-semibold text-ink">From Page to Screen</h2>
      <div className="flex items-start gap-4">
        <SafeCoverImage src={anime.targetCover} alt="" mediaType="anime" variant="thumbnail"
          className="aspect-[2/3] w-16 shrink-0 rounded-md object-cover" />
        <div className="min-w-0 space-y-2">
          <p className="font-display text-lg font-semibold text-ink">{anime.targetTitle}</p>
          {checkpoint && <p className="text-xs text-muted">{checkpoint}</p>}
          <Link href={`/story/${anime.targetId}?open=1`}
            className="pk-touch-target inline-flex items-center gap-2 rounded-lg bg-surface px-3 py-2 text-sm font-medium text-accent hover:bg-elevated">
            <Play size={15} aria-hidden="true" /> View anime
          </Link>
        </div>
      </div>
    </section>
  );
}
