'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Bookmark, Check, Star } from 'lucide-react';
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
  const [coords, setCoords] = useState<{ left: number; top?: number; bottom?: number }>({ left: 0, top: 0 });
  const cardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!hovered) return;
    const close = () => setHovered(false);
    window.addEventListener('scroll', close, { passive: true, capture: true });
    return () => window.removeEventListener('scroll', close, { capture: true });
  }, [hovered]);

  const openPopup = () => {
    const rect = cardRef.current?.getBoundingClientRect();
    if (rect) {
      const popupWidth = 256;
      const left = Math.max(
        12,
        Math.min(window.innerWidth - popupWidth - 12, rect.left + rect.width / 2 - popupWidth / 2)
      );
      if (window.innerHeight - rect.bottom >= 230 || rect.top < 280) {
        setCoords({ left, top: Math.max(72, rect.bottom + 8) });
      } else {
        setCoords({ left, bottom: window.innerHeight - rect.top + 8 });
      }
    }
    setHovered(true);
  };

  return (
    <article
      ref={cardRef}
      onMouseEnter={openPopup}
      onMouseLeave={() => setHovered(false)}
      onFocus={openPopup}
      onBlur={() => setHovered(false)}
      className="group relative flex flex-col hover:z-30 focus-within:z-30"
    >
      {/* Clean poster-first container (Letterboxd / MUBI feel) */}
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
            className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/75 via-black/20 to-transparent opacity-80 transition-opacity group-hover:opacity-100"
          />
        </Link>

        {/* Minimal format tag bottom-left */}
        <span className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#f2ebe1]/90 backdrop-blur-sm">
          {TYPE_LABEL[story.mediaType]}
        </span>

        {/* Rating bottom-right */}
        {story.rating !== null && (
          <span className="pointer-events-none absolute bottom-2 right-2 inline-flex items-center gap-0.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-[#f2ebe1] backdrop-blur-sm">
            <Star className="h-2.5 w-2.5 fill-accent text-accent" aria-hidden="true" />
            {story.rating.toFixed(1)}
          </span>
        )}

        {/* Quick shelf bookmark button top-right (appears on hover or when saved) */}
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
          className={`absolute right-2 top-2 inline-flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-md transition-all duration-200 ${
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
          {story.year ?? 'Classic'} ·{' '}
          {story.status === 'upcoming' && story.totalUnits === null
            ? 'Upcoming'
            : formatUnitText(story.totalUnits, story.unitLabel)}
        </p>
      </div>

      {/* Clean hover popup rendered in a portal so overflow-x rails never clip it */}
      {hovered &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            aria-hidden="true"
            style={{ left: coords.left, top: coords.top, bottom: coords.bottom }}
            className="pointer-events-none fixed z-30 w-64 overflow-hidden rounded-xl border border-border bg-surface shadow-xl"
          >
            {(story.bannerImage || story.coverImage) && (
              <div className="relative h-24 w-full bg-elevated">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={story.bannerImage || story.coverImage || ''}
                  alt=""
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-surface to-transparent" />
              </div>
            )}
            <div className="p-3 pt-2">
              <p className="font-display text-xs font-semibold leading-snug text-ink">{story.title}</p>
              <p className="mt-1 text-[11px] text-muted">
                {TYPE_LABEL[story.mediaType]} · {story.year ?? 'Classic'} ·{' '}
                {story.status === 'upcoming' && story.totalUnits === null
                  ? 'Upcoming'
                  : formatUnitText(story.totalUnits, story.unitLabel)}
                {story.genres.length > 0 ? ` · ${story.genres.slice(0, 2).join(', ')}` : ''}
              </p>
              {story.synopsis && (
                <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-muted">{story.synopsis}</p>
              )}
            </div>
          </div>,
          document.body
        )}
    </article>
  );
}
