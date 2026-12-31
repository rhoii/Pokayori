'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, BookOpen, Bookmark, Play, Star } from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { storyPath } from '@/lib/catalog/storyUrl';
import { classifyDisplayCategory } from '@/lib/catalog/classification';
import { useShelf } from '@/lib/store/shelfStore';
import { setAmbientBackdrop } from '@/lib/store/ambientBackdrop';
import type { MoodTag, StoryItem } from '@/types/story';
import type { DisplayMediaCategory } from '@/lib/catalog/classification';
import styles from './ExploreLibrary.module.css';

const discoveryFilters: { label: string; mood: MoodTag | 'all'; genre: string }[] = [
  { label: 'All', mood: 'all', genre: 'all' },
  { label: 'Cozy', mood: 'rainy-comfort', genre: 'all' },
  ...['Adventure', 'Mystery', 'Romance', 'Fantasy', 'Action', 'Comedy', 'Drama', 'Slice of Life'].map((genre) => ({ label: genre, mood: 'all' as const, genre })),
];

export function ExploreMoodFilters({ mood, genre, onChange }: {
  mood: MoodTag | 'all';
  genre: string;
  onChange: (mood: MoodTag | 'all', genre: string) => void;
}) {
  return (
    <div className={styles.moods} role="group" aria-label="Discovery filters">
      {discoveryFilters.map((filter) => (
        <button key={filter.label} type="button"
          aria-pressed={mood === filter.mood && genre.toLowerCase() === filter.genre.toLowerCase()}
          onClick={() => onChange(filter.mood, filter.genre)}>
          {filter.label}
        </button>
      ))}
    </div>
  );
}

export function featuredExploreStories(stories: StoryItem[]) {
  return [...new Map(stories.map((story) => [story.id, story])).values()]
    .filter((story) => story.coverImage || story.coverFallbackImage)
    .slice(0, 9);
}

export function ExploreFeature({ stories }: { stories: StoryItem[] }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ storyId: string; message: string; failed?: boolean } | null>(null);
  const { getEntry, upsertFromStory, removeEntry, mounted } = useShelf();
  const featured = featuredExploreStories(stories);
  const index = Math.max(0, featured.findIndex((story) => story.id === selectedId));
  const story = featured[index];
  useEffect(() => {
    if (!story) return;
    const isReadingStory = story.mediaType === 'manga' || story.mediaType === 'manhwa';
    const src = isReadingStory
      ? story.coverImage || story.coverFallbackImage || story.bannerImage
      : story.bannerImage || story.coverImage || story.coverFallbackImage;
    setAmbientBackdrop(src || null);
  }, [story]);
  if (!story) return null;
  const saved = mounted && Boolean(getEntry(story.id));
  const category = classifyDisplayCategory(story);
  const reading = category === 'manga' || category === 'manhwa';
  const format = category === 'tv' ? 'TV' : category.charAt(0).toUpperCase() + category.slice(1);
  const cleanSynopsis = story.synopsis?.replace(/\s*\(Source:[^)]*\)\s*$/i, '').trim() ?? '';
  const toggleSaved = () => {
    const ok = saved
      ? removeEntry(story.id, { inlineFeedback: true })
      : upsertFromStory(story, 'plan_to', { inlineFeedback: true });
    setFeedback({ storyId: story.id, message: ok ? (saved ? 'Removed from My Shelf.' : 'Saved to My Shelf.') : 'Could not update My Shelf.', failed: !ok });
  };

  const books = featured.length >= 3
    ? [featured[(index + featured.length - 1) % featured.length], story, featured[(index + 1) % featured.length]]
    : featured;

  return (
    <section className={styles.feature} aria-label="Featured stories">
      <div className={styles.editorial} key={story.id}>
        <h2><Link href={storyPath(story)}>{story.title}</Link></h2>
        <div className={styles.metadata}>
          {story.rating != null && <><span className={styles.rating} aria-label={`Rating ${story.rating.toFixed(1)}`}><Star size={12.5} fill="currentColor" aria-hidden="true" />{story.rating.toFixed(1)}</span><span aria-hidden="true" className="opacity-45">·</span></>}
          {story.year != null && <><span className="tabular-nums">{story.year}</span><span aria-hidden="true" className="opacity-45">·</span></>}
          <span>{format}</span>
        </div>
        {cleanSynopsis && <p>{cleanSynopsis}</p>}
        <div className={styles.featureActions}>
          <Link href={`${storyPath(story)}?open=1`} className={styles.primaryAction}>
            {reading ? <BookOpen size={14} aria-hidden="true" /> : <Play size={13} fill="currentColor" aria-hidden="true" />}
            {reading ? 'Read' : 'Watch'}
          </Link>
          <Link href={storyPath(story)} className={styles.view}>Details</Link>
          <button type="button" className={styles.save} aria-label={saved ? `Remove ${story.title} from My Shelf` : `Save ${story.title} to My Shelf`}
            title={saved ? 'Saved to My Shelf' : 'Save to My Shelf'}
            aria-pressed={saved} onClick={toggleSaved}>
            <Bookmark key={saved ? 'saved' : 'unsaved'} className={styles.bookmarkIcon} size={15} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
          </button>
        </div>
        <div role="status" aria-live="polite" className={feedback?.storyId === story.id && feedback.failed ? styles.inlineError : 'sr-only'}>
          {feedback?.storyId === story.id && <>{feedback.message} {feedback.failed &&
            <button type="button" onClick={toggleSaved}>Retry</button>}</>}
        </div>
      </div>
      <div className={styles.shelf}>
        <div className={styles.books}>
          {books.map((book) => {
            const cover = <span className={styles.cover}>
              <SafeCoverImage src={book.coverImage} fallbackSrc={book.coverFallbackImage} alt=""
                mediaType={book.mediaType} sizes="(max-width: 760px) 25vw, 150px" className="h-full w-full" />
            </span>;
            return book.id === story.id ? (
              <Link key={book.id} href={storyPath(book)} aria-label={book.title}
                className={`${styles.book} ${styles.currentBook}`}>{cover}</Link>
            ) : (
              <button key={book.id} type="button" aria-label={`Feature ${book.title}`}
                onClick={() => setSelectedId(book.id)} className={styles.book}>{cover}</button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function CategoryFeaturedStory({ stories, category, heading, headerAction }: {
  stories: StoryItem[];
  category: DisplayMediaCategory | 'manhua';
  heading?: string;
  headerAction?: React.ReactNode;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pointerInside, setPointerInside] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);
  const interactionPaused = pointerInside || focusInside;
  const cancelHoverSelect = () => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };
  const scheduleHoverSelect = (id: string) => {
    cancelHoverSelect();
    hoverTimerRef.current = window.setTimeout(() => {
      setSelectedId(id);
      hoverTimerRef.current = null;
    }, 120);
  };
  useEffect(() => () => cancelHoverSelect(), []);
  const featured = useMemo(() => {
    const unique = [...new Map(stories.map((item) => [item.id, item])).values()];
    const isReadingCategory = category === 'manga' || category === 'manhwa' || category === 'manhua';
    if (isReadingCategory) {
      return unique.filter((item) => item.coverImage || item.coverFallbackImage || item.bannerImage).slice(0, 5);
    }
    const withBackdrop = unique.filter((item) => Boolean(item.bannerImage));
    const pool = withBackdrop.length >= 3
      ? withBackdrop
      : unique.filter((item) => item.bannerImage || item.coverImage || item.coverFallbackImage);
    return pool.slice(0, 5);
  }, [stories, category]);
  const selectedIndex = selectedId ? featured.findIndex((item) => item.id === selectedId) : -1;
  const index = selectedIndex >= 0 ? selectedIndex : 0;
  const story = featured[index];
  const step = (offset: number) => {
    if (!featured.length) return;
    setSelectedId(featured[(index + offset + featured.length) % featured.length].id);
  };

  useEffect(() => {
    const preference = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!preference) return;
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener?.('change', update);
    return () => preference.removeEventListener?.('change', update);
  }, []);

  useEffect(() => {
    if (!story || !selectedId) return;
    if (selectedIndex < 0) setSelectedId(story.id);
  }, [selectedId, selectedIndex, story]);

  useEffect(() => {
    if (reducedMotion || interactionPaused || featured.length < 2) return;
    const timer = window.setInterval(() => {
      setSelectedId((current) => {
        const currentIndex = featured.findIndex((item) => item.id === current);
        const activeIndex = currentIndex < 0 ? 0 : currentIndex;
        return featured[(activeIndex + 1) % featured.length].id;
      });
    }, 7000);
    return () => window.clearInterval(timer);
  }, [featured, interactionPaused, reducedMotion]);

  const reading = category === 'manga' || category === 'manhwa' || category === 'manhua';
  useEffect(() => {
    if (!story) return;
    const src = reading
      ? story.coverImage || story.coverFallbackImage || story.bannerImage
      : story.bannerImage || story.coverImage || story.coverFallbackImage;
    setAmbientBackdrop(src || null);
  }, [story, reading]);

  const format = category === 'tv' ? 'TV' : category.charAt(0).toUpperCase() + category.slice(1);
  if (!story) return null;
  const detailsHref = storyPath(story);
  const actionHref = detailsHref + '?open=1';
  return (
    <section aria-label={`Featured ${format} story`} className={`${styles.categoryFeature} ${reading ? styles.categoryFeatureReading : ''}`}
      onPointerEnter={() => setPointerInside(true)} onPointerLeave={() => setPointerInside(false)}
      onFocusCapture={() => setFocusInside(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusInside(false);
      }}>
      {/* Mobile always uses crisp portrait cover; desktop uses 16:9 HD backdrop for watchable formats, clean book stage for reading */}
      <SafeCoverImage
        src={story.coverImage || story.coverFallbackImage || story.bannerImage}
        fallbackSrc={story.bannerImage || story.coverFallbackImage}
        alt={story.title}
        mediaType={story.mediaType}
        variant="poster"
        priority
        sizes="100vw"
        className={`${styles.categoryFeatureArtwork} !bg-transparent md:hidden [&_img]:object-top`}
      />
      {reading && (
        <div aria-hidden="true" className="hero-reading-stage pointer-events-none absolute inset-0 -z-[2] hidden overflow-hidden md:block" />
      )}
      {!reading && (
        <SafeCoverImage
          src={story.bannerImage || story.coverImage || story.coverFallbackImage}
          fallbackSrc={story.coverImage || story.coverFallbackImage}
          alt={story.title}
          mediaType={story.mediaType}
          variant="backdrop"
          priority
          sizes="100vw"
          className={`${styles.categoryFeatureArtwork} !hidden !bg-transparent md:!block`}
        />
      )}
      <div aria-hidden="true" className={styles.categoryFeatureScrim} />
      <div className={styles.categoryFeatureInner}>
        {(heading || headerAction) && (
          <div className="flex items-center justify-between gap-3">
            {heading && (
              <h1
                className={`shrink-0 font-display text-xl font-semibold tracking-tight sm:text-2xl ${
                  reading
                    ? 'text-[#fff6e9] [text-shadow:0_2px_10px_rgba(0,0,0,.55)] md:text-ink md:[text-shadow:none]'
                    : 'text-[#fff6e9] [text-shadow:0_2px_10px_rgba(0,0,0,.55)]'
                }`}
              >
                {heading}
              </h1>
            )}
            {headerAction && (
              <div className="min-w-0 flex-1 max-w-[175px] sm:max-w-none sm:flex-none sm:w-72 md:w-80">
                {headerAction}
              </div>
            )}
          </div>
        )}

        <div className={styles.categoryFeatureFooter}>
          <div className="min-w-0 max-w-[36rem] space-y-4">
            <h2 className="font-display text-[clamp(2rem,4vw,3.6rem)] font-semibold leading-[1.14] tracking-[-0.02em] text-[#fff6e9] [text-shadow:0_2px_12px_rgba(0,0,0,.55)]">
              <Link href={detailsHref} className="transition-colors hover:text-[#f0c27b]">{story.title}</Link>
            </h2>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13.5px] font-medium text-[#f3e4d0]">
              {story.rating != null && <><span className="inline-flex items-center gap-1 font-semibold text-[#f0c27b] tabular-nums"><Star size={13} fill="currentColor" aria-hidden="true" />{story.rating.toFixed(1)}</span><span aria-hidden="true" className="opacity-45">·</span></>}
              {story.year != null && <><span className="tabular-nums">{story.year}</span><span aria-hidden="true" className="opacity-45">·</span></>}
              <span>{format}</span>
              {story.genres.length > 0 && <><span aria-hidden="true" className="opacity-45">·</span><span className="opacity-80">{story.genres.slice(0, 2).join(', ')}</span></>}
            </div>
            {story.synopsis && <p className="line-clamp-3 max-w-[48ch] text-sm leading-[1.68] text-[#f8ecdd] [text-shadow:0_1px_8px_rgba(0,0,0,.55)] sm:text-[15.5px]">{story.synopsis.replace(/\s*\(Source:[^)]*\)\s*$/i, '').trim()}</p>}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link href={actionHref} className="hero-pill-primary inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#e59a52] px-7 text-sm font-semibold text-[#16100b] transition-all duration-150 hover:bg-[#f0ab6a] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent">
                {reading ? <BookOpen size={15} aria-hidden="true" /> : <Play size={14} fill="currentColor" aria-hidden="true" />}
                {reading ? 'Read' : 'Watch'}
              </Link>
              <Link href={detailsHref} className="hero-pill-secondary inline-flex h-11 items-center justify-center rounded-full px-6 text-sm font-medium transition-all duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent">
                View details
              </Link>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-center gap-7 md:h-full md:justify-end">
            {reading && (
              <div className="hero-featured-book-stage my-auto hidden items-center justify-center md:flex">
                <Link
                  key={`${story.id}-book`}
                  href={detailsHref}
                  aria-label={`View ${story.title}`}
                  className="hero-featured-book block aspect-[2/3] h-[clamp(290px,48vh,430px)] shrink-0 rounded-[4px_8px_8px_4px]"
                >
                  <span className="hero-featured-book-cover block h-full w-full overflow-hidden rounded-[inherit]">
                    <SafeCoverImage
                      src={story.coverImage || story.coverFallbackImage || story.bannerImage}
                      fallbackSrc={story.coverFallbackImage}
                      alt=""
                      mediaType={story.mediaType}
                      variant="poster"
                      priority
                      sizes="320px"
                      className="h-full w-full object-cover"
                    />
                    <span aria-hidden="true" className="hero-book-spine pointer-events-none absolute inset-y-0 left-0 w-[10px]" />
                  </span>
                </Link>
              </div>
            )}

            {featured.length > 1 && (
              <div className={styles.categoryFeatureNav} aria-label="Featured story navigation">
                <button type="button" aria-label="Previous featured story" onClick={() => step(-1)}><ArrowLeft size={15} aria-hidden="true" /></button>
                <div className={styles.categoryFeatureIndicators} aria-label={`Story ${index + 1} of ${featured.length}`}>
                  {featured.map((item, itemIndex) => {
                    const isCurrent = itemIndex === index;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-label={`Show ${item.title}`}
                        aria-current={isCurrent ? 'true' : undefined}
                        title={item.title}
                        onClick={() => {
                          cancelHoverSelect();
                          setSelectedId(item.id);
                        }}
                        onMouseEnter={() => scheduleHoverSelect(item.id)}
                        onMouseLeave={cancelHoverSelect}
                        className={styles.categoryFeaturePosterBtn}
                      >
                        <span className={styles.categoryFeaturePosterWrap}>
                          <SafeCoverImage
                            src={item.coverImage || item.coverFallbackImage || item.bannerImage}
                            fallbackSrc={item.coverFallbackImage}
                            alt=""
                            mediaType={item.mediaType}
                            variant="poster"
                            priority
                            sizes="88px"
                            className="h-full w-full object-cover"
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>
                <button type="button" aria-label="Next featured story" onClick={() => step(1)}><ArrowRight size={15} aria-hidden="true" /></button>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
