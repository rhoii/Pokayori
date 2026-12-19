'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { BookOpen, Bookmark, Check, Play, Star } from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { classifyDisplayCategory, type DisplayMediaCategory } from '@/lib/catalog/classification';
import { useShelf } from '@/lib/store/shelfStore';
import { formatUnitText } from '@/lib/utils/sanitize';
import type { StoryItem } from '@/types/story';

const TYPE_LABEL: Record<DisplayMediaCategory, string> = {
  movie: 'Film',
  tv: 'Series',
  anime: 'Anime',
  donghua: 'Donghua',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

const STATUS_LABEL: Record<StoryItem['status'], string> = {
  ongoing: 'Ongoing',
  completed: 'Completed',
  upcoming: 'Upcoming',
  hiatus: 'Hiatus',
  cancelled: 'Cancelled',
  unknown: '',
};

const PREVIEW_DELAY_MS = 500;
const PREVIEW_WIDTH = 252;
const PREVIEW_HEIGHT_EST = 225;

export function StoryCard({
  story,
  enablePreview = false,
}: {
  story: StoryItem;
  enablePreview?: boolean;
}) {
  const { getEntry, upsertFromStory, removeEntry, mounted } = useShelf();
  const entry = mounted ? getEntry(story.id) : undefined;
  const unitText = formatUnitText(story.totalUnits, story.unitLabel, story.status);
  const displayCategory = classifyDisplayCategory(story);

  const cardRef = useRef<HTMLDivElement>(null);
  const hoverTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [previewPos, setPreviewPos] = useState<{ left: number; top: number } | null>(null);

  const clearTimers = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const hidePreview = useCallback(() => {
    clearTimers();
    setPreviewPos(null);
  }, [clearTimers]);

  useEffect(() => {
    if (!enablePreview) return;
    const onScroll = () => hidePreview();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      clearTimers();
    };
  }, [enablePreview, hidePreview, clearTimers]);

  const schedulePreview = useCallback(() => {
    if (!enablePreview || typeof window === 'undefined') return;
    if (!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) return;
    clearTimers();
    hoverTimerRef.current = window.setTimeout(() => {
      const el = cardRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const gap = 12;
      const fitsRight = rect.right + gap + PREVIEW_WIDTH <= vw - 16;
      const left = fitsRight
        ? rect.right + gap
        : Math.max(16, rect.left - gap - PREVIEW_WIDTH);
      const top = Math.max(76, Math.min(vh - PREVIEW_HEIGHT_EST - 16, rect.top));
      setPreviewPos({ left, top });
    }, PREVIEW_DELAY_MS);
  }, [enablePreview, clearTimers]);

  const scheduleClose = useCallback(() => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setPreviewPos(null);
    }, 120);
  }, [clearTimers]);

  const watchable = story.mediaType !== 'manga' && story.mediaType !== 'manhwa';
  const statusText =
    story.mediaType === 'movie' && story.status === 'completed'
      ? 'Released'
      : STATUS_LABEL[story.status];

  return (
    <article
      ref={cardRef}
      onMouseEnter={schedulePreview}
      onMouseLeave={scheduleClose}
      className="group relative flex flex-col"
    >
      {/* Unobstructed 2:3 artwork — restrained cover depth & dimensional shadow */}
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg bg-surface shadow-[0_10px_24px_-12px_rgba(0,0,0,0.42)] ring-1 ring-inset ring-[var(--overlay-ink)]/10 transition-all duration-300 ease-out after:pointer-events-none after:absolute after:inset-y-0 after:left-0 after:w-[3px] after:bg-[linear-gradient(90deg,var(--scrim-soft),transparent)] group-hover:-translate-y-1 group-hover:shadow-cozy">
        <Link href={`/story/${story.id}`} className="block h-full w-full">
          <SafeCoverImage
            src={story.coverImage}
            alt={story.title}
            mediaType={story.mediaType}
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        </Link>

        {/* Discreet top-right bookmark toggle */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            if (entry) {
              removeEntry(story.id);
            } else {
              upsertFromStory(story, 'plan_to');
            }
          }}
          aria-label={
            entry ? `Remove ${story.title} from My Shelf` : `Save ${story.title} to My Shelf`
          }
          aria-pressed={Boolean(entry)}
          title={entry ? 'Remove from My Shelf' : 'Save to My Shelf'}
          className={`pk-touch-target absolute right-2 top-2 inline-flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-sm transition-all duration-150 active:scale-90 ${
            entry
              ? 'bg-sage text-accent-ink opacity-100'
              : 'bg-[var(--scrim-soft)] text-[var(--overlay-ink)] opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:bg-accent hover:text-accent-ink'
          }`}
        >
          {entry ? (
            <Check size={14} strokeWidth={2.4} aria-hidden="true" />
          ) : (
            <Bookmark size={14} aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Natural 2-line editorial title & calm metadata */}
      <div className="mt-2.5 space-y-1 px-0.5">
        <Link href={`/story/${story.id}`} className="block">
          <h3
            title={story.title}
            className="line-clamp-2 font-display text-[15px] font-medium leading-[1.3] tracking-[-0.01em] text-ink transition-colors group-hover:text-accent"
          >
            {story.title}
          </h3>
        </Link>
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
          <span>{TYPE_LABEL[displayCategory]}</span>
          <span aria-hidden="true">·</span>
          <span>{story.year ?? unitText}</span>
          {story.rating !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span className="inline-flex shrink-0 items-center gap-0.5 font-medium tabular-nums text-accent">
                <Star size={11} className="fill-accent" aria-hidden="true" />
                {story.rating.toFixed(1)}
              </span>
            </>
          )}
        </p>
      </div>

      {enablePreview &&
        previewPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            onMouseEnter={clearTimers}
            onMouseLeave={scheduleClose}
            style={{
              left: `${previewPos.left}px`,
              top: `${previewPos.top}px`,
              width: `${PREVIEW_WIDTH}px`,
            }}
            className="animate-pk-fade fixed z-40 rounded-xl border border-border bg-elevated p-3.5 shadow-lg"
          >
            <h4 className="font-display text-[15px] font-semibold leading-snug text-ink">
              {story.title}
            </h4>
            <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
              <span>{TYPE_LABEL[displayCategory]}</span>
              {story.year && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{story.year}</span>
                </>
              )}
              {statusText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{statusText}</span>
                </>
              )}
              {story.rating !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-0.5 font-medium tabular-nums text-accent">
                    <Star size={11} className="fill-accent" aria-hidden="true" />
                    {story.rating.toFixed(1)}
                  </span>
                </>
              )}
            </p>
            {story.genres.length > 0 && (
              <p className="mt-1.5 text-xs text-muted">
                {story.genres.slice(0, 3).join(' · ')}
              </p>
            )}
            {story.synopsis && (
              <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ink/85">
                {story.synopsis}
              </p>
            )}
            {story.status !== 'upcoming' && (
              <div className="mt-2.5 flex items-center justify-between border-t border-border-subtle pt-2">
                <Link
                  href={`/story/${story.id}?open=1`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-accent transition-opacity hover:opacity-80"
                >
                  {watchable ? (
                    <>
                      <Play size={12} aria-hidden="true" />
                      <span>{entry && entry.progress > 0 ? 'Resume' : 'Watch'}</span>
                    </>
                  ) : (
                    <>
                      <BookOpen size={12} aria-hidden="true" />
                      <span>{entry && entry.progress > 0 ? 'Resume' : 'Read'}</span>
                    </>
                  )}
                </Link>
                <span className="text-xs text-muted">{unitText}</span>
              </div>
            )}
          </div>,
          document.body
        )}
    </article>
  );
}
