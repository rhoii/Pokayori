'use client';

import React from 'react';
import Link from 'next/link';
import { Bookmark, Check, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { useDragScroll } from '@/lib/hooks/useDragScroll';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import { useShelf } from '@/lib/store/shelfStore';
import { useToast } from '@/components/ui/Toast';
import { formatUnitText } from '@/lib/utils/sanitize';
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
  const { getEntry, upsertFromStory, removeEntry, undoRemove, mounted } = useShelf();
  const { showToast } = useToast();

  if (!items.length) return null;

  const hasOverflow = canScrollLeft || canScrollRight;

  return (
    <section aria-labelledby="story-recs-heading" className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <h2
          id="story-recs-heading"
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
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors duration-150 hover:border-accent hover:text-accent disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Scroll recommendations right"
              disabled={!canScrollRight}
              onClick={() => scroll(1)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface text-muted transition-colors duration-150 hover:border-accent hover:text-accent disabled:opacity-35"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <div className="relative min-w-0">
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
          className={`no-scrollbar flex gap-4 overflow-x-auto pb-2 pt-1 select-none focus:outline-none sm:gap-5 [&_a]:[-webkit-user-drag:none] [&_img]:[-webkit-user-drag:none] [@media(pointer:coarse)]:snap-x [@media(pointer:coarse)]:snap-proximity ${
            dragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        >
          {items.map((item) => {
            const saved = mounted ? Boolean(getEntry(item.id)) : false;
            const metaLine = [
              MEDIA_LABEL[item.mediaType],
              item.year,
              item.totalUnits ? formatUnitText(item.totalUnits, item.unitLabel) : null,
            ]
              .filter(Boolean)
              .join(' · ');

            return (
              <article
                key={item.id}
                className="group relative w-[44%] max-w-[11.5rem] shrink-0 snap-start sm:w-[29%] md:w-[21%] lg:w-[17.5%]"
              >
                <div
                  className={`relative aspect-[2/3] overflow-hidden rounded-xl bg-surface shadow-cozy transition-transform duration-200 ease-out ${
                    dragging ? '' : 'group-hover:-translate-y-0.5'
                  }`}
                >
                  <Link href={`/story/${item.id}`} className="block h-full w-full">
                    <SafeCoverImage
                      src={item.coverImage}
                      alt={item.title}
                      mediaType={item.mediaType}
                      className="h-full w-full object-cover"
                    />
                  </Link>

                  <button
                    type="button"
                    aria-label={saved ? `Remove ${item.title} from My Shelf` : `Save ${item.title} to My Shelf`}
                    aria-pressed={saved}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      if (saved) {
                        removeEntry(item.id);
                        showToast({
                          message: `Removed "${item.title}" from My Shelf`,
                          actionLabel: 'Undo',
                          onAction: undoRemove,
                        });
                      } else {
                        upsertFromStory(item, 'plan_to');
                        showToast({
                          message: `Saved "${item.title}" to My Shelf`,
                          tone: 'success',
                        });
                      }
                    }}
                    className={`pk-touch-target absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-150 ${
                      saved
                        ? 'border-accent bg-accent text-accent-ink opacity-100'
                        : 'border-border bg-surface/90 text-ink opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:border-accent hover:text-accent'
                    }`}
                  >
                    {saved ? (
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                </div>

                <Link href={`/story/${item.id}`} className="mt-2.5 block space-y-1">
                  <h3 className="line-clamp-2 text-sm font-medium leading-snug text-ink transition-colors duration-150 group-hover:text-accent">
                    {item.title}
                  </h3>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                    <span className="truncate">{metaLine}</span>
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
    </section>
  );
}
