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
      className={`absolute inset-0 h-full w-full object-cover object-[center_22%] transition-[transform,filter] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${isExpanded ? 'scale-100 brightness-100' : 'scale-[1.06] brightness-[0.78] group-hover:scale-[1.03] group-hover:brightness-95'}`}
    />
  );
}

export function StoryGallery({ stories }: { stories: StoryItem[] }) {
  const { getEntry, upsertFromStory, removeEntry, mounted: shelfMounted } = useShelf();

  const items = stories
    .filter((s) => Boolean(s.bannerImage || s.coverImage))
    .slice(0, 5);

  const [activeIndex, setActiveIndex] = useState(0);
  const mobileTrackRef = useRef<HTMLDivElement | null>(null);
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
    }, 90);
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
      className="home-story-gallery md:relative md:left-1/2 md:w-[min(calc(100vw-2rem),1680px)] md:-translate-x-1/2 md:px-4 lg:px-8"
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
                transitionProperty: 'flex-grow, box-shadow',
                transitionDuration: '640ms',
                transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className={`featured-story-panel group relative min-w-[56px] cursor-pointer overflow-hidden rounded-xl bg-surface will-change-[flex-grow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent motion-reduce:transition-none lg:min-w-[76px] ${
                isExpanded
                  ? 'md:flex-[6.4_1_0%] lg:flex-[8_1_0%]'
                  : 'md:flex-[1_1_0%] lg:flex-[1_1_0%]'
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
                className={`featured-story-overlay absolute inset-x-0 bottom-0 z-10 p-6 md:p-9 lg:p-11 motion-reduce:transition-none ${
                  isExpanded
                    ? 'pointer-events-auto translate-y-0 opacity-100 transition-[opacity,transform] duration-[380ms] delay-[160ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
                    : 'pointer-events-none translate-y-3 opacity-0 transition-[opacity,transform] duration-150 ease-out'
                }`}
              >
                <div className="w-[min(30rem,46vw)] space-y-3">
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
                    className="featured-story-actions flex flex-wrap items-center gap-2 pt-1 lg:gap-2.5 lg:pt-1.5"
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

      {/* Mobile Scroll-Snap Gallery (strictly md:hidden — desktop untouched) */}
      <div
        ref={mobileTrackRef}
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
          const isCurrent = idx === activeIndex;
          const primaryLabel =
            entry?.status === 'in_progress' && entry.progress > 0
              ? 'Resume'
              : watchable
                ? 'Watch'
                : 'Read';

          return (
            <article
              key={story.id}
              data-active={isCurrent ? 'true' : 'false'}
              className={`home-featured-card featured-story-panel relative h-[430px] w-[86vw] shrink-0 snap-center overflow-hidden rounded-[20px] bg-surface transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none ${
                isCurrent ? 'scale-100 opacity-100' : 'scale-[0.94] opacity-70'
              }`}
            >
              <button type="button" aria-label={'Details for ' + story.title} className="block h-full w-full"
                onClick={e => openDetails(story, e.currentTarget)}>
                <GalleryArtwork story={story} isExpanded priority={isCurrent} prepare={idx === (activeIndex + 1) % items.length} />
              </button>

              <div aria-hidden="true" className="featured-story-scrim is-expanded pointer-events-none absolute inset-0" />

              <div className="featured-story-overlay absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2 p-5">
                <div className="flex items-center gap-2 featured-story-meta text-[11px] font-medium tracking-[0.02em]">
                  <span className="featured-story-accent uppercase tracking-[0.08em]">{FORMAT_LABEL[story.mediaType]}</span>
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
                        <Star size={11} className="fill-current" aria-hidden="true" />
                        {story.rating.toFixed(1)}
                      </span>
                    </>
                  )}
                </div>

                <Link href={storyPath(story)}>
                  <h2 className="line-clamp-2 font-display text-[1.6rem] font-semibold leading-[1.08] tracking-[-0.015em] featured-story-title">
                    {story.title}
                  </h2>
                </Link>

                {story.synopsis && (
                  <p className="line-clamp-1 featured-story-synopsis text-[13px] leading-snug">
                    {story.synopsis}
                  </p>
                )}

                <div className="featured-story-actions flex items-center gap-2 pt-1.5">
                  <Link
                    href={storyPath(story) + '?open=1'}
                    className={buttonClasses({ variant: 'primary', size: 'sm', className: 'featured-story-action min-h-[42px] px-5' })}
                  >
                    {watchable ? (
                      <Play size={14} fill="currentColor" aria-hidden="true" />
                    ) : (
                      <BookOpen size={14} aria-hidden="true" />
                    )}
                    {primaryLabel}
                  </Link>

                  <ShelfBookmarkButton title={story.title} saved={saved}
                    onClick={(e) => toggleSave(e, story, saved)} />
                  <button
                    type="button"
                    aria-label={`More details for ${story.title}`}
                    className="gallery-details-button"
                    onClick={e => openDetails(story, e.currentTarget)}
                  >
                    <Info size={16} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {items.length > 1 && (
        <div
          aria-label="Featured stories"
          className="mt-3 flex items-center justify-center gap-1.5 md:hidden"
        >
          {items.map((story, idx) => {
            const active = idx === activeIndex;
            return (
              <button
                key={story.id}
                type="button"
                aria-label={`Show ${story.title}`}
                aria-current={active ? 'true' : undefined}
                onClick={() => {
                  const track = mobileTrackRef.current;
                  const target = track?.children[idx] as HTMLElement | undefined;
                  if (track && target) {
                    track.scrollTo({ left: target.offsetLeft - track.offsetLeft, behavior: 'smooth' });
                  }
                  setActiveIndex(idx);
                }}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  active ? 'w-6 bg-accent' : 'w-1.5 bg-border hover:bg-muted'
                }`}
              />
            );
          })}
        </div>
      )}
      <QuickDetailsModal story={detailsStory} onClose={closeDetails} />
    </section>
  );
}
