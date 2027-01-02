'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React, { useId } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { ShelfBookmarkButton } from '@/components/ui/ShelfBookmarkButton';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { useDragScroll } from '@/lib/hooks/useDragScroll';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import { useShelf } from '@/lib/store/shelfStore';
import type { StoryItem } from '@/types/story';

const MEDIA_LABEL: Record<StoryItem['mediaType'], string> = {
  movie: 'Movie',
  tv: 'TV',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

export function StoryRecommendations({
  title,
  items,
}: {
  title: string;
  items: StoryItem[];
}) {
  const { rail: railRef, dragging, scroll, dragProps } = useDragScroll();
  const { canScrollLeft, canScrollRight } = useScrollEdges(railRef, [items.length]);
  const { getEntry, upsertFromStory, removeEntry, mounted } = useShelf();
  const headingId = useId();

  if (!items.length) return null;

  const hasOverflow = canScrollLeft || canScrollRight;

  return (
    <section aria-labelledby={headingId} className="story-recommendations space-y-2">
      <div className="flex items-baseline justify-between gap-4">
        <h2
          id={headingId}
          className="font-display text-xl font-semibold tracking-tight text-ink sm:text-2xl"
        >
          {title}
        </h2>
        {hasOverflow && (
          <div className="hidden items-center gap-1.5 sm:flex">
            <button
              type="button"
              aria-label="Scroll recommendations left"
              disabled={!canScrollLeft}
              onClick={() => scroll(-1)}
              className="pk-touch-target flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface/60 text-muted transition-colors duration-150 hover:border-accent hover:text-accent disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Scroll recommendations right"
              disabled={!canScrollRight}
              onClick={() => scroll(1)}
              className="pk-touch-target flex h-8 w-8 items-center justify-center rounded-full border border-border-subtle bg-surface/60 text-muted transition-colors duration-150 hover:border-accent hover:text-accent disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div className="story-recs-viewport relative min-w-0">
        <div
          ref={railRef}
          tabIndex={0}
          aria-label={title}
          {...dragProps}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              scroll(1);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              scroll(-1);
            }
          }}
          className={`no-scrollbar story-recs-scroll overflow-x-auto select-none [&_a]:[-webkit-user-drag:none] [&_img]:[-webkit-user-drag:none] [@media(pointer:coarse)]:snap-x [@media(pointer:coarse)]:snap-proximity ${
            dragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          <div className="story-recs-track">
          {items.map((item) => {
            const saved = mounted ? Boolean(getEntry(item.id)) : false;
            const metaLine = [
              MEDIA_LABEL[item.mediaType],
              item.year,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <article
                key={item.id}
                className="story-recs-card group relative shrink-0 snap-start"
              >
                <div
                  className={`story-recs-cover relative aspect-[2/3] rounded-md bg-surface ${dragging ? 'is-dragging' : ''}`}
                >
                  <Link href={storyPath(item)} className="block h-full w-full overflow-hidden rounded-md">
                    <SafeCoverImage
                      src={item.coverImage}
                      alt={item.title}
                      mediaType={item.mediaType}
                      variant="poster"
                      className="h-full w-full object-cover"
                    />
                  </Link>

                  <ShelfBookmarkButton title={item.title} saved={saved} onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (saved) removeEntry(item.id);
                    else upsertFromStory(item, 'plan_to');
                  }} />
                </div>

                <Link href={storyPath(item)} className="story-recs-caption block space-y-1">
                  <h3 className="line-clamp-2 font-display text-base font-medium leading-[1.3] tracking-[-0.01em] text-ink transition-colors duration-150 group-hover:text-accent">
                    {item.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
                    <span>{metaLine}</span>
                    {typeof item.rating === 'number' && (
                      <span className="inline-flex shrink-0 items-center gap-0.5 font-medium tabular-nums text-accent">
                        <Star className="h-3 w-3" fill="currentColor" aria-hidden="true" />
                        {item.rating.toFixed(1)}
                      </span>
                    )}
                  </div>
                </Link>
              </article>
            );
          })}
          </div>
        </div>
      </div>
    </section>
  );
}
