'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BookOpen, Bookmark, Check, Play, Star } from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import type { StoryItem } from '@/types/story';
import { formatUnitText } from '@/lib/utils/sanitize';
import { useShelf } from '@/lib/store/shelfStore';

const TYPE_LABEL: Record<StoryItem['mediaType'], string> = {
  movie: 'Film',
  tv: 'Series',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

export function StoryCard({ story }: { story: StoryItem }) {
  const { getEntry, upsertFromStory, mounted } = useShelf();
  const entry = mounted ? getEntry(story.id) : undefined;
  const [hovered, setHovered] = useState(false);
  const isRead = story.mediaType === 'manga' || story.mediaType === 'manhwa';
  const unitText =
    story.status === 'upcoming' && story.totalUnits === null
      ? 'Upcoming'
      : formatUnitText(story.totalUnits, story.unitLabel);

  return (
    <article
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      className="group relative flex flex-col"
    >
      {/* Clean poster-first container with in-card hover overlay */}
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl bg-surface ring-1 ring-white/5 transition-all duration-300 group-hover:-translate-y-1 group-hover:ring-accent/60 group-hover:shadow-cozy">
        <Link href={`/story/${story.id}`} className="block h-full w-full">
          <SafeCoverImage
            src={story.coverImage}
            alt={story.title}
            mediaType={story.mediaType}
            className="h-full w-full transition-transform duration-500 group-hover:scale-[1.04]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/20 to-transparent opacity-80 transition-opacity duration-200 group-hover:opacity-0"
          />

          {/* In-card hover overlay */}
          {hovered && (
            <div
              aria-hidden="true"
              className="animate-pk-fade pointer-events-none absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-[#110f0d]/95 via-[#110f0d]/55 to-[#110f0d]/25 p-3.5"
            >
              <div className="animate-pk-pop m-auto flex h-11 w-11 items-center justify-center rounded-full bg-accent text-[#110f0d] shadow-lg">
                {isRead ? (
                  <BookOpen className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4 translate-x-[1px] fill-current" />
                )}
              </div>

              <div className="space-y-1">
                <p className="line-clamp-3 font-display text-sm font-semibold leading-snug text-[#f2ebe1]">
                  {story.title}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#f2ebe1]/80">
                  <span>{story.year ?? 'Classic'}</span>
                  {story.rating !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-0.5 font-semibold text-accent">
                        <Star className="h-3 w-3 fill-accent text-accent" />
                        {story.rating.toFixed(1)}
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </Link>

        {/* Minimal format tag bottom-left (fades out on hover) */}
        <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#f2ebe1]/90 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-0">
          {TYPE_LABEL[story.mediaType]}
        </span>

        {/* Rating bottom-right (fades out on hover) */}
        {story.rating !== null && (
          <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-0.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#f2ebe1] backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-0">
            <Star className="h-2.5 w-2.5 fill-accent text-accent" aria-hidden="true" />
            {story.rating.toFixed(1)}
          </span>
        )}

        {/* Quick shelf bookmark button top-right */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            upsertFromStory(story, entry ? entry.status : 'in_progress');
          }}
          aria-label={
            entry ? `${story.title} is on your shelf` : `Add ${story.title} to your shelf`
          }
          title={entry ? 'On your shelf' : 'Add to shelf'}
          className={`absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-md transition-all duration-150 active:scale-90 ${
            entry
              ? 'bg-sage text-[#110f0d] opacity-100'
              : 'bg-black/65 text-[#f2ebe1] opacity-100 hover:bg-accent hover:text-[#110f0d]'
          }`}
        >
          {entry ? (
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Crisp borderless caption below poster */}
      <div className="mt-2.5 space-y-0.5 px-0.5">
        <Link href={`/story/${story.id}`} className="block">
          <h3 title={story.title} className="line-clamp-1 font-display text-sm font-semibold text-ink transition-colors group-hover:text-accent">
            {story.title}
          </h3>
        </Link>
        <p className="text-[11px] text-muted">
          {story.year ?? 'Classic'} · {unitText}
        </p>
      </div>
    </article>
  );
}
