'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { BookOpen, Info, Play, Star } from 'lucide-react';
import { QuickDetailsModal } from '@/components/catalog/QuickDetailsModal';
import { ShelfBookmarkButton } from '@/components/ui/ShelfBookmarkButton';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import {
  featuredArtworkSources,
  featuredPosterSource,
  isLandscapeArtwork,
} from '@/lib/utils/featuredArtwork';
import { useShelf } from '@/lib/store/shelfStore';
import { setAmbientBackdrop } from '@/lib/store/ambientBackdrop';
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
    const posterSrc = featuredPosterSource(story.coverImage || story.bannerImage);
    return (
      <div className={`featured-poster-art absolute inset-0 ${isExpanded ? '' : 'is-collapsed'}`} aria-hidden="true">
        <SafeCoverImage
          src={posterSrc}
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
      sizes={isExpanded || prepare ? '(max-width: 767px) 92vw, 100vw' : '1280px'}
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
      className={`absolute inset-0 h-full w-full object-cover object-[center_20%] transition-[transform,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${isExpanded ? 'scale-100' : 'scale-[1.04]'}`}
    />
  );
}

const SPOTLIGHT_INTERVAL_MS = 9000;

function cleanHeroSynopsis(text?: string | null): string {
  if (!text) return '';
  return text.replace(/\s*\(Source:[^)]*\)\s*$/i, '').trim();
}

export function StoryGallery({ stories }: { stories: StoryItem[] }) {
  const { getEntry, upsertFromStory, removeEntry, mounted: shelfMounted } = useShelf();

  const items = stories
    .filter((s) => Boolean(s.bannerImage || s.coverImage))
    .slice(0, 5);

  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const mobileTrackRef = useRef<HTMLDivElement | null>(null);
  const mobileAutoScrollRef = useRef(false);
  const mobileAutoScrollTimerRef = useRef<number | undefined>(undefined);
  const hoverTimerRef = useRef<number | null>(null);
  const [detailsStory, setDetailsStory] = useState<StoryItem | null>(null);
  const detailsTrigger = useRef<HTMLElement | null>(null);
  const previousIndex = useRef(0);
  const restoringFocus = useRef(false);
  const posterButtons = useRef<(HTMLButtonElement | null)[]>([]);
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
      window.clearTimeout(mobileAutoScrollTimerRef.current);
    };
  }, []);

  const scrollMobileTrackTo = (idx: number) => {
    const track = mobileTrackRef.current;
    if (!track || track.offsetParent === null) return;
    const first = track.children[0] as HTMLElement | undefined;
    const target = track.children[idx] as HTMLElement | undefined;
    if (!first || !target) return;
    mobileAutoScrollRef.current = true;
    window.clearTimeout(mobileAutoScrollTimerRef.current);
    mobileAutoScrollTimerRef.current = window.setTimeout(() => {
      mobileAutoScrollRef.current = false;
    }, 750);
    track.scrollTo({ left: target.offsetLeft - first.offsetLeft, behavior: 'smooth' });
  };

  useEffect(() => {
    if (items.length <= 1 || paused || detailsStory) return;
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      const next = (activeIndex + 1) % items.length;
      scrollMobileTrackTo(next);
      setActiveIndex(next);
    }, SPOTLIGHT_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [items.length, paused, detailsStory, activeIndex]);

  const activeStory = items.length > 0 ? (items[Math.min(activeIndex, items.length - 1)] ?? items[0]) : undefined;

  useEffect(() => {
    if (!activeStory) return;
    const src = isWatchable(activeStory.mediaType)
      ? activeStory.bannerImage || activeStory.coverImage
      : activeStory.coverImage || activeStory.bannerImage;
    setAmbientBackdrop(src || null);
  }, [activeStory]);

  if (!activeStory) return null;
  const activeEntry = shelfMounted ? getEntry(activeStory.id) : undefined;
  const activeSaved = Boolean(activeEntry);
  const activeWatchable = isWatchable(activeStory.mediaType);
  const activePrimaryLabel =
    activeEntry?.status === 'in_progress' && activeEntry.progress > 0
      ? 'Resume'
      : activeWatchable
        ? 'Watch'
        : 'Read';

  const scheduleSelect = (idx: number) => {
    if (detailsStory) return;
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    if (idx === activeIndex) return;
    hoverTimerRef.current = window.setTimeout(() => {
      setActiveIndex(idx);
    }, 120);
  };

  const cancelPendingSelect = () => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      cancelPendingSelect();
      const next = (idx + 1) % items.length;
      setActiveIndex(next);
      posterButtons.current[next]?.focus({ preventScroll: true });
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      cancelPendingSelect();
      const next = (idx - 1 + items.length) % items.length;
      setActiveIndex(next);
      posterButtons.current[next]?.focus({ preventScroll: true });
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
      className="home-story-gallery md:relative md:left-1/2 md:w-screen md:-translate-x-1/2"
    >
      {/* Desktop & Tablet Full-Screen Hero + 5 Standing Book Posters */}
      <div
        role="region"
        aria-label="Featured story gallery"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => {
          setPaused(false);
          cancelPendingSelect();
        }}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setPaused(false);
          }
        }}
        className="hero-spotlight relative hidden h-[clamp(560px,100dvh,960px)] w-full overflow-hidden md:block"
        data-reading={activeWatchable ? 'false' : 'true'}
      >
        {/* Cross-fading full-bleed background artwork (watchable formats only; reading formats use clean book stage) */}
        {items.map((story, idx) => {
          const isCurrent = idx === activeIndex;
          const watchable = isWatchable(story.mediaType);
          return (
            <div
              key={story.id}
              aria-hidden={!isCurrent}
              className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isCurrent ? 'z-[1] opacity-100' : 'z-0 opacity-0'
              }`}
            >
              {watchable ? (
                <div className="hero-artwork-mask absolute inset-0">
                  <GalleryArtwork
                    story={story}
                    isExpanded={isCurrent}
                    priority={idx === 0 || isCurrent}
                    prepare={idx === (activeIndex + 1) % items.length}
                  />
                </div>
              ) : (
                <div className="hero-reading-stage absolute inset-0 overflow-hidden" />
              )}
            </div>
          );
        })}

        {/* Smooth bottom-left & bottom-edge cinema scrim for watchable backdrops */}
        {activeWatchable && (
          <div aria-hidden="true" className="hero-spotlight-scrim pointer-events-none absolute inset-0 z-[2]" />
        )}
        <div aria-hidden="true" className="hero-spotlight-fade-bottom pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-40" />

        {/* Aligned Foreground: Clean Typography Left + Standing Book (for reading) & 5 Switcher Posters Right */}
        <div className="relative z-10 mx-auto flex h-full max-w-[var(--container-max)] items-center justify-between gap-10 px-[clamp(2.5rem,5vw,4.5rem)] pb-[clamp(3rem,6vh,5rem)] pt-[clamp(4rem,8vh,6.5rem)]">
          <div
            key={activeStory.id}
            className="featured-story-overlay hero-spotlight-copy min-w-0 max-w-[36rem] space-y-4"
          >
            <h2 className="font-display text-[clamp(2.4rem,4.3vw,3.85rem)] font-semibold leading-[1.12] tracking-[-0.02em] featured-story-title">
              {activeStory.title}
            </h2>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 featured-story-meta text-[13.5px] font-medium">
              {hasReliableRating(activeStory.rating) && (
                <>
                  <span className="featured-story-rating inline-flex items-center gap-1 font-semibold tabular-nums">
                    <Star size={13} className="fill-current" aria-hidden="true" />
                    {activeStory.rating.toFixed(1)}
                  </span>
                  <span aria-hidden="true" className="opacity-45">·</span>
                </>
              )}
              {activeStory.year && (
                <>
                  <span className="tabular-nums">{activeStory.year}</span>
                  <span aria-hidden="true" className="opacity-45">·</span>
                </>
              )}
              <span>{FORMAT_LABEL[activeStory.mediaType]}</span>
              {activeStory.genres.length > 0 && (
                <>
                  <span aria-hidden="true" className="opacity-45">·</span>
                  <span className="opacity-80">{activeStory.genres.slice(0, 2).join(', ')}</span>
                </>
              )}
            </div>

            {activeStory.synopsis && (
              <p className="line-clamp-3 max-w-[48ch] featured-story-synopsis text-sm leading-[1.68] lg:text-[15.5px]">
                {cleanHeroSynopsis(activeStory.synopsis)}
              </p>
            )}

            <div className="featured-story-actions flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={storyPath(activeStory) + '?open=1'}
                className="featured-story-action hero-pill-primary inline-flex h-11 items-center justify-center gap-2 rounded-full px-7 text-sm font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                {activeWatchable ? (
                  <Play size={14} fill="currentColor" aria-hidden="true" />
                ) : (
                  <BookOpen size={15} aria-hidden="true" />
                )}
                {activePrimaryLabel}
              </Link>

              <button
                type="button"
                className="hero-pill-secondary inline-flex h-11 items-center justify-center rounded-full px-6 text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                onClick={(e) => openDetails(activeStory, e.currentTarget)}
              >
                Details
              </button>

              <ShelfBookmarkButton
                title={activeStory.title}
                saved={activeSaved}
                onClick={(e) => toggleSave(e, activeStory, activeSaved)}
                className="hero-pill-icon"
              />
            </div>
          </div>

          <div className="flex h-full shrink-0 flex-col items-center justify-end gap-7 lg:gap-8">
            {!activeWatchable && (
              <div className="hero-featured-book-stage my-auto flex items-center justify-center">
                <Link
                  key={`${activeStory.id}-book`}
                  href={storyPath(activeStory)}
                  aria-label={activeStory.title}
                  className="hero-featured-book hero-spotlight-copy block aspect-[2/3] h-[clamp(300px,50vh,450px)] shrink-0 rounded-[4px_8px_8px_4px]"
                >
                  <span className="hero-featured-book-cover block h-full w-full overflow-hidden rounded-[inherit]">
                    <SafeCoverImage
                      src={activeStory.coverImage || activeStory.bannerImage}
                      alt={activeStory.title}
                      mediaType={activeStory.mediaType}
                      variant="poster"
                      priority
                      sizes="340px"
                      className="h-full w-full object-cover"
                    />
                    <span aria-hidden="true" className="hero-book-spine pointer-events-none absolute inset-y-0 left-0 w-[10px]" />
                  </span>
                </Link>
              </div>
            )}

            {/* 5 Standing Book Posters (replaces pagination dots) */}
            {items.length > 1 && (
              <div
                role="group"
                aria-label="Featured story posters"
                className="hero-book-row flex shrink-0 items-end gap-2.5 pb-1 lg:gap-3"
              >
              {items.map((story, idx) => {
                const isCurrent = idx === activeIndex;
                return (
                  <button
                    key={story.id}
                    ref={(el) => {
                      posterButtons.current[idx] = el;
                    }}
                    type="button"
                    aria-label={story.title}
                    aria-pressed={isCurrent}
                    title={story.title}
                    onMouseEnter={() => scheduleSelect(idx)}
                    onMouseLeave={cancelPendingSelect}
                    onFocus={() => {
                      if (!restoringFocus.current) setActiveIndex(idx);
                    }}
                    onKeyDown={(e) => handleKeyDown(e, idx)}
                    onClick={() => {
                      cancelPendingSelect();
                      setActiveIndex(idx);
                    }}
                    className={`hero-book-poster group relative aspect-[2/3] w-[62px] shrink-0 overflow-hidden rounded-[6px] transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:w-[76px] ${
                      isCurrent
                        ? 'is-active -translate-y-2.5 scale-[1.06] opacity-100'
                        : 'opacity-72 hover:-translate-y-1.5 hover:opacity-100'
                    }`}
                  >
                    <SafeCoverImage
                      src={story.coverImage || story.bannerImage}
                      alt=""
                      mediaType={story.mediaType}
                      variant="poster"
                      priority
                      sizes="96px"
                      className="h-full w-full object-cover"
                    />
                    <span aria-hidden="true" className="hero-book-spine pointer-events-none absolute inset-y-0 left-0 w-[6px]" />
                    {isCurrent && !paused && !detailsStory && (
                      <span
                        key={`${story.id}-progress`}
                        aria-hidden="true"
                        className="hero-book-progress pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px]"
                      />
                    )}
                  </button>
                );
              })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile Full-Width Scroll-Snap Hero (strictly md:hidden — desktop untouched) */}
      <div
        ref={mobileTrackRef}
        className="home-featured-mobile no-scrollbar relative left-1/2 flex w-screen -translate-x-1/2 snap-x snap-mandatory overflow-x-auto md:hidden"
        onTouchStart={() => {
          mobileAutoScrollRef.current = false;
          window.clearTimeout(mobileAutoScrollTimerRef.current);
          setPaused(true);
        }}
        onTouchEnd={() => setPaused(false)}
        onTouchCancel={() => setPaused(false)}
        onScroll={e => {
          if (mobileAutoScrollRef.current) return;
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
          const isUpcoming = idx === (activeIndex + 1) % items.length;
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
              className="home-featured-card featured-story-panel relative h-[clamp(520px,calc(100dvh-100px-env(safe-area-inset-bottom,0px)),880px)] w-screen shrink-0 snap-start overflow-hidden bg-transparent"
            >
              <button type="button" aria-label={'Details for ' + story.title} className="block h-full w-full"
                onClick={e => openDetails(story, e.currentTarget)}>
                <SafeCoverImage
                  src={story.coverImage || story.bannerImage}
                  fallbackSrc={story.bannerImage}
                  alt={story.title}
                  mediaType={story.mediaType}
                  variant="poster"
                  priority={idx === 0 || isCurrent || isUpcoming}
                  sizes="100vw"
                  className="h-full w-full [&_img]:object-cover [&_img]:object-top"
                />
              </button>

              <div aria-hidden="true" className="featured-story-scrim is-expanded pointer-events-none absolute inset-0" />

              <div className="featured-story-overlay absolute inset-x-0 bottom-0 z-10 flex flex-col items-center gap-2 px-6 pb-5 pt-14 text-center">
                <Link href={storyPath(story)}>
                  <h2 className="line-clamp-2 font-display text-[1.9rem] font-semibold leading-[1.12] tracking-[-0.02em] featured-story-title">
                    {story.title}
                  </h2>
                </Link>

                <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 featured-story-meta text-xs font-medium">
                  {hasReliableRating(story.rating) && (
                    <>
                      <span className="featured-story-rating inline-flex items-center gap-1 font-semibold tabular-nums">
                        <Star size={11} className="fill-current" aria-hidden="true" />
                        {story.rating.toFixed(1)}
                      </span>
                      <span aria-hidden="true" className="opacity-45">·</span>
                    </>
                  )}
                  {story.year && (
                    <>
                      <span className="tabular-nums">{story.year}</span>
                      <span aria-hidden="true" className="opacity-45">·</span>
                    </>
                  )}
                  <span>{FORMAT_LABEL[story.mediaType]}</span>
                  {story.genres.length > 0 && (
                    <>
                      <span aria-hidden="true" className="opacity-45">·</span>
                      <span className="text-[#f5ebdb]/80">{story.genres[0]}</span>
                    </>
                  )}
                </div>

                <div className="featured-story-actions flex items-center justify-center gap-2.5 pt-2">
                  <Link
                    href={storyPath(story) + '?open=1'}
                    className="featured-story-action inline-flex h-10 items-center justify-center gap-2 rounded-full px-7 text-sm font-semibold"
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
                  scrollMobileTrackTo(idx);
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
