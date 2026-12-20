'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React from 'react';
import Link from 'next/link';
import { BookOpen, Play, Star } from 'lucide-react';
import { ShelfBookmarkButton } from '@/components/ui/ShelfBookmarkButton';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { StoryCard } from '@/components/catalog/StoryCard';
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

function LeadStory({ story }: { story: StoryItem }) {
  const { getEntry, upsertFromStory, removeEntry, mounted } = useShelf();
  const entry = mounted ? getEntry(story.id) : undefined;
  const displayCategory = classifyDisplayCategory(story);
  const unitText = formatUnitText(story.totalUnits, story.unitLabel, story.status);
  const watchable = story.mediaType !== 'manga' && story.mediaType !== 'manhwa';

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[2/3] w-full rounded-lg bg-surface shadow-[0_14px_34px_-14px_rgba(0,0,0,0.48)] ring-1 ring-inset ring-[var(--overlay-ink)]/10 transition-all duration-300 ease-out after:pointer-events-none after:absolute after:inset-y-0 after:left-0 after:w-[4px] after:bg-[linear-gradient(90deg,var(--scrim-soft),transparent)] group-hover:-translate-y-1 group-hover:shadow-cozy">
        <Link href={storyPath(story)} className="block h-full w-full overflow-hidden rounded-lg">
          <SafeCoverImage
            src={story.coverImage}
            alt={story.title}
            mediaType={story.mediaType}
            variant="featured"
            className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.025]"
          />
        </Link>

        <ShelfBookmarkButton title={story.title} saved={Boolean(entry)} onClick={(e) => {
          e.preventDefault();
          if (entry) removeEntry(story.id);
          else upsertFromStory(story, 'plan_to');
        }} />
      </div>

      <div className="mt-3.5 space-y-2">
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted">
          <span>{TYPE_LABEL[displayCategory]}</span>
          {story.year && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{story.year}</span>
            </>
          )}
          {unitText && (
            <>
              <span aria-hidden="true">·</span>
              <span>{unitText}</span>
            </>
          )}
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

        <Link href={storyPath(story)} className="block">
          <h3 className="font-display text-xl font-medium leading-[1.2] tracking-[-0.015em] text-ink transition-colors group-hover:text-accent sm:text-2xl">
            {story.title}
          </h3>
        </Link>

        {story.synopsis && (
          <p className="line-clamp-3 text-sm leading-relaxed text-muted">
            {story.synopsis}
          </p>
        )}

        {story.status !== 'upcoming' && (
          <div className="pt-0.5">
            <Link
              href={storyPath(story) + '?open=1'}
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
          </div>
        )}
      </div>
    </article>
  );
}

export function EditorialSpread({
  lead,
  supporting,
  reverse = false,
}: {
  lead: StoryItem;
  supporting: StoryItem[];
  reverse?: boolean;
}) {
  return (
    <section
      aria-label={`Featured spread: ${lead.title}`}
      className="grid grid-cols-1 gap-y-8 md:grid-cols-12 md:items-start md:gap-x-7 lg:gap-x-10"
    >
      <div className={`md:col-span-5 lg:col-span-4 ${reverse ? 'md:order-2' : 'md:order-1'}`}>
        <LeadStory story={lead} />
      </div>

      <div
        className={`grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:col-span-7 lg:col-span-8 lg:gap-x-5 lg:gap-y-7 ${
          reverse ? 'md:order-1' : 'md:order-2'
        }`}
      >
        {supporting.map((story) => (
          <StoryCard key={story.id} story={story} enablePreview />
        ))}
      </div>
    </section>
  );
}
