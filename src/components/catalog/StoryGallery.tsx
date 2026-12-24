'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Info, Play, Star } from 'lucide-react';
import { buttonClasses } from '@/components/ui/Button';
import { QuickDetailsModal } from '@/components/catalog/QuickDetailsModal';
import { ShelfBookmarkButton } from '@/components/ui/ShelfBookmarkButton';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { featuredArtworkSources, featuredPosterSource, isLandscapeArtwork } from '@/lib/utils/featuredArtwork';
import { useShelf } from '@/lib/store/shelfStore';
import type { MediaType, StoryItem } from '@/types/story';

const FORMAT_LABEL: Record<MediaType, string> = {
  movie: 'Film',
  tv: 'Series',
  anime: 'Anime',
  manga: 'Manga',
  manhwa: 'Manhwa',
};

function isWatchable(mediaType: MediaType): boolean {
  return mediaType === 'movie' || mediaType === 'tv' || mediaType === 'anime';
}

function hasReliableRating(rating: number | null): rating is number {
  return typeof rating === 'number' && Number.isFinite(rating) && rating > 0 && rating < 9.9;
}

/**
 * Keeps base artwork visible until any dedicated backdrop finishes loading
 * and decoding, preventing blank frames or mid-transition flashes.
 */
type GalleryArtworkProps = {
  story: StoryItem;
  isExpanded: boolean;
  priority: boolean;
  prepare?: boolean;
};

function GalleryArtwork(props: GalleryArtworkProps) {
  return <GalleryArtworkImage key={JSON.stringify([props.story.bannerImage, props.story.coverImage])} {...props} />;
}

function GalleryArtworkImage({ story, isExpanded, priority, prepare = false }: GalleryArtworkProps) {
  const backdrop = featuredArtworkSources(story.bannerImage, story.coverImage);
  const [usePoster, setUsePoster] = useState(!backdrop);

  if (usePoster || !backdrop) {
    return (
      <div className={`featured-poster-art absolute inset-0 ${isExpanded ? '' : 'is-collapsed'}`} aria-hidden="true">
        <SafeCoverImage
          src={featuredPosterSource(story.coverImage || story.bannerImage)}
          alt={story.title}
          mediaType={story.mediaType}
          priority={priority}
          className="featured-poster-art-image"
        />
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={backdrop.src}
      srcSet={backdrop.srcSet}
      sizes={isExpanded || prepare ? '(max-width: 767px) 92vw, 75vw' : '800px'}
      alt=""
      loading={priority || prepare ? 'eager' : 'lazy'}
      decoding="async"
      fetchPriority={priority ? 'high' : prepare ? 'low' : undefined}
      onLoad={e => {
        const { naturalWidth, naturalHeight } = e.currentTarget;
        if (!isLandscapeArtwork(naturalWidth, naturalHeight) || (!backdrop.srcSet && naturalWidth < 900)) {
          setUsePoster(true);
        }
      }}
      onError={() => setUsePoster(true)}
      className="absolute inset-0 h-full w-full object-cover object-[center_22%]"
    />
  );
}

export function StoryGallery({ stories }: { stories: StoryItem[] }) {
  const { getEntry, upsertFromStory, removeEntry, mounted: shelfMounted } = useShelf();

  const items = stories
    .filter((s) => Boolean(s.bannerImage || s.coverImage))
    .slice(0, 5);

  const [activeIndex, setActiveIndex] = useState(0);
  const hoverTimerRef = useRef<number | null>(null);
  const [detailsStory, setDetailsStory] = useState<StoryItem | null>(null);
  const detailsTrigger = useRef<HTMLElement | null>(null);
  const previousIndex = useRef(0);
  const restoringFocus = useRef(false);
  const artworkButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const openDetails = (story: StoryItem, trigger: HTMLElement) => {
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    previousIndex.current = activeIndex;
    detailsTrigger.current = trigger;
    setDetailsStory(story);
  };
  const closeDetails = () => {
    setDetailsStory(null);
    setActiveIndex(previousIndex.current);
    const trigger = detailsTrigger.current;
    window.requestAnimationFrame(() => {
      restoringFocus.current = true;
      trigger?.focus({ preventScroll: true });
      restoringFocus.current = false;
    });
  };

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    };
  }, []);

  if (items.length === 0) return null;

  const scheduleExpand = (idx: number) => {
    if (detailsStory) return;
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    if (idx === activeIndex) return;
    hoverTimerRef.current = window.setTimeout(() => {
      setActiveIndex(idx);
    }, 175);
  };

  const cancelPendingExpand = () => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      cancelPendingExpand();
      const next = (idx + 1) % items.length;
      setActiveIndex(next);
      artworkButtons.current[next]?.focus({ preventScroll: true });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      cancelPendingExpand();
      const next = (idx - 1 + items.length) % items.length;
      setActiveIndex(next);
      artworkButtons.current[next]?.focus({ preventScroll: true });
    }
  };

  const toggleSave = (e: React.MouseEvent, story: StoryItem, saved: boolean) => {
    e.preventDefault();
    e.stopPropagation();
    if (saved) {
      removeEntry(story.id);
    } else {
      upsertFromStory(story, 'plan_to');
    }
  };

  return (
    <section
      aria-label="Featured stories"
      className="home-story-gallery md:relative md:left-1/2 md:w-[min(94.5vw,1800px)] md:-translate-x-1/2 md:px-8 lg:px-12"
    >
      {/* Desktop & Tablet Widened Interactive Gallery */}
      <div
        role="region"
        aria-label="Featured story gallery"
        onMouseLeave={cancelPendingExpand}
        className="hidden h-[clamp(440px,54vh,520px)] gap-3 md:flex"
      >
        {items.map((story, idx) => {
          const isExpanded = idx === activeIndex;
          const entry = shelfMounted ? getEntry(story.id) : undefined;
          const saved = Boolean(entry);
          const watchable = isWatchable(story.mediaType);
          const primaryLabel =
            entry?.status === 'in_progress' && entry.progress > 0
              ? 'Resume'
              : watchable
                ? 'Watch'
                : 'Read';

          return (
            <div
              key={story.id}
              onMouseEnter={() => scheduleExpand(idx)}
              onMouseLeave={cancelPendingExpand}
              onFocus={() => { if (!restoringFocus.current) setActiveIndex(idx); }}
              style={{
                transitionProperty: 'flex-grow, flex-basis',
                transitionDuration: '580ms',
                transitionTimingFunction: 'var(--ease-out-expo, cubic-bezier(0.16, 1, 0.3, 1))',
              }}
              className={`featured-story-panel group relative cursor-pointer overflow-hidden rounded-xl bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isExpanded
                  ? 'md:flex-[6.4] lg:flex-[8]'
                  : 'min-w-[64px] md:flex-[1] lg:min-w-[76px] lg:flex-[1]'
              }`}
            >
              <button ref={el => { artworkButtons.current[idx] = el; }} type="button" className="absolute inset-0 h-full w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                aria-label={'Details for ' + story.title}
                onPointerDown={e => { if (!isExpanded) e.preventDefault(); }}
                onKeyDown={e => handleKeyDown(e, idx)}
                onClick={e => {
                  cancelPendingExpand();
                  openDetails(story, e.currentTarget);
                }}>
                <GalleryArtwork story={story} isExpanded={isExpanded} priority={isExpanded} prepare={idx === (activeIndex + 1) % items.length} />
              </button>

              {/* Strengthened localized bottom-left scrim; upper/right artwork stays bright */}
              <div
                aria-hidden="true"
                className={`featured-story-scrim pointer-events-none absolute inset-0 transition-opacity duration-500 ${isExpanded ? 'is-expanded' : ''}`}
              />

              {/* Staged Expanded Story Information (pauses fade-in until width opens; fades out fast) */}
              <div
                aria-hidden={!isExpanded}
                className={`featured-story-overlay absolute inset-x-0 bottom-0 z-10 p-9 lg:p-11 ${
                  isExpanded
                    ? 'pointer-events-auto translate-y-0 opacity-100 transition-all duration-300 delay-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)]'
                    : 'pointer-events-none translate-y-2 opacity-0 transition-all duration-150 ease-out'
                }`}
              >
                <div className="w-[min(480px,48vw)] space-y-3">
                  <div className="flex items-center gap-2 featured-story-meta text-xs font-medium">
                    <span className="featured-story-accent">{FORMAT_LABEL[story.mediaType]}</span>
                    {story.year && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{story.year}</span>
                      </>
                    )}
                    {hasReliableRating(story.rating) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="featured-story-rating inline-flex items-center gap-1 tabular-nums">
                          <Star size={12} className="fill-current" aria-hidden="true" />
                          {story.rating.toFixed(1)}
                        </span>
                      </>
                    )}
                  </div>

                  <h2 className="line-clamp-2 font-display text-2xl font-semibold leading-[1.12] tracking-tight featured-story-title lg:text-[2.15rem]">
                    {story.title}
                  </h2>

                  {story.synopsis && (
                    <p className="line-clamp-2 max-w-[46ch] featured-story-synopsis text-sm leading-relaxed sm:text-[15px]">
                      {story.synopsis}
                    </p>
                  )}

                  <div
                    className="featured-story-actions flex items-center gap-2.5 pt-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Link
                      href={storyPath(story) + '?open=1'}
                      tabIndex={isExpanded ? 0 : -1}
                      className={buttonClasses({ variant: 'primary', size: 'md', className: 'featured-story-action' })}
                    >
                      {watchable ? (
                        <Play size={14} fill="currentColor" aria-hidden="true" />
                      ) : (
                        <BookOpen size={14} aria-hidden="true" />
                      )}
                      {primaryLabel}
                    </Link>

                    <ShelfBookmarkButton title={story.title} saved={saved} inline tabIndex={isExpanded ? 0 : -1}
                      onClick={(e) => toggleSave(e, story, saved)} />
                    <button type="button" tabIndex={isExpanded ? 0 : -1} className="gallery-details-button"
                      onClick={e => openDetails(story, e.currentTarget)}><Info size={15} /> Details</button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Mobile Scroll-Snap Gallery (88-92% width with adjacent story peek) */}
      <div
        className="home-featured-mobile no-scrollbar -mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 md:hidden"
        onScroll={e => {
          const track = e.currentTarget;
          const first = track.children[0] as HTMLElement | undefined;
          const second = track.children[1] as HTMLElement | undefined;
          const step = first && second ? second.offsetLeft - first.offsetLeft : 0;
          if (step > 0) setActiveIndex(Math.max(0, Math.min(items.length - 1, Math.round(track.scrollLeft / step))));
        }}
      >
        {items.map((story, idx) => {
          const entry = shelfMounted ? getEntry(story.id) : undefined;
          const saved = Boolean(entry);
          const watchable = isWatchable(story.mediaType);
          const primaryLabel =
            entry?.status === 'in_progress' && entry.progress > 0
              ? 'Resume'
              : watchable
                ? 'Watch'
                : 'Read';

          return (
            <article
              key={story.id}
              className="home-featured-card featured-story-panel relative h-[430px] w-[89vw] shrink-0 snap-start overflow-hidden rounded-xl bg-surface sm:w-[86vw]"
            >
              <button type="button" aria-label={'Details for ' + story.title} className="block h-full w-full"
                onClick={e => openDetails(story, e.currentTarget)}>
                <GalleryArtwork story={story} isExpanded priority={idx === activeIndex} prepare={idx === (activeIndex + 1) % items.length} />
              </button>

              <div aria-hidden="true" className="featured-story-scrim is-expanded pointer-events-none absolute inset-0" />

              <div className="featured-story-overlay absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2.5 p-6">
                <div className="flex items-center gap-2 featured-story-meta text-xs font-medium">
                  <span className="featured-story-accent">{FORMAT_LABEL[story.mediaType]}</span>
                  {story.year && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{story.year}</span>
                    </>
                  )}
                  {hasReliableRating(story.rating) && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="featured-story-rating inline-flex items-center gap-1 tabular-nums">
                        <Star size={12} className="fill-current" aria-hidden="true" />
                        {story.rating.toFixed(1)}
                      </span>
                    </>
                  )}
                </div>

                <Link href={storyPath(story)}>
                  <h2 className="line-clamp-2 font-display text-2xl font-semibold leading-tight featured-story-title">
                    {story.title}
                  </h2>
                </Link>

                {story.synopsis && (
                  <p className="line-clamp-2 featured-story-synopsis text-sm leading-snug">
                    {story.synopsis}
                  </p>
                )}

                <div className="featured-story-actions flex items-center gap-2.5 pt-1">
                  <Link
                    href={storyPath(story) + '?open=1'}
                    className={buttonClasses({ variant: 'primary', size: 'sm', className: 'featured-story-action min-h-[40px] px-4' })}
                  >
                    {watchable ? (
                      <Play size={13} fill="currentColor" aria-hidden="true" />
                    ) : (
                      <BookOpen size={13} aria-hidden="true" />
                    )}
                    {primaryLabel}
                  </Link>

                  <ShelfBookmarkButton title={story.title} saved={saved} inline
                    onClick={(e) => toggleSave(e, story, saved)} />
                  <button type="button" className="gallery-details-button" onClick={e => openDetails(story, e.currentTarget)}>
                    <Info size={15} /> Details
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <QuickDetailsModal story={detailsStory} onClose={closeDetails} />
    </section>
  );
}
