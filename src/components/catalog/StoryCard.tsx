'use client';

import React from 'react';
import Link from 'next/link';
import { Bookmark, Check, Star } from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { useToast } from '@/components/ui/Toast';
import { useShelf } from '@/lib/store/shelfStore';
import { formatUnitText } from '@/lib/utils/sanitize';
import type { StoryItem } from '@/types/story';

const TYPE_LABEL: Record<StoryItem['mediaType'], string> = {
  movie: 'Film',
  tv: 'Series',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

export function StoryCard({ story }: { story: StoryItem }) {
  const { getEntry, upsertFromStory, removeEntry, undoRemove, mounted } = useShelf();
  const { showToast } = useToast();
  const entry = mounted ? getEntry(story.id) : undefined;
  const unitText = formatUnitText(story.totalUnits, story.unitLabel, story.status);

  return (
    <article className="group relative flex flex-col">
      {/* Unobstructed 2:3 artwork — clean edges, zero bright border */}
      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg bg-surface transition-all duration-300 ease-out group-hover:-translate-y-1 group-hover:shadow-cozy">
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
              showToast({
                message: `Removed "${story.title}" from My Shelf`,
                actionLabel: 'Undo',
                onAction: undoRemove,
              });
            } else {
              upsertFromStory(story, 'plan_to');
              showToast({
                message: `Saved "${story.title}" to My Shelf`,
                tone: 'success',
              });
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
            className="line-clamp-2 font-display text-sm font-semibold leading-snug text-ink transition-colors group-hover:text-accent"
          >
            {story.title}
          </h3>
        </Link>
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
          <span>{TYPE_LABEL[story.mediaType]}</span>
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
    </article>
  );
}
