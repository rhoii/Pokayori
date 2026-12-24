'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, BookOpen, Bookmark, Play, Star } from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { storyPath } from '@/lib/catalog/storyUrl';
import { classifyDisplayCategory } from '@/lib/catalog/classification';
import { useShelf } from '@/lib/store/shelfStore';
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
  if (!story) return null;
  const saved = mounted && Boolean(getEntry(story.id));
  const category = classifyDisplayCategory(story);
  const format = category === 'tv' ? 'TV' : category.charAt(0).toUpperCase() + category.slice(1);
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
        <span className={styles.eyebrow}>Featured story</span>
        <h2><Link href={storyPath(story)}>{story.title}</Link></h2>
        <div className={styles.metadata}>
          <span>{format}</span>
          {story.year != null && <><span aria-hidden="true">·</span><span>{story.year}</span></>}
          {story.rating != null && <><span aria-hidden="true">·</span><span className={styles.rating} aria-label={`Rating ${story.rating.toFixed(1)}`}><Star size={13} fill="currentColor" aria-hidden="true" />{story.rating.toFixed(1)}</span></>}
        </div>
        {story.synopsis && <p>{story.synopsis}</p>}
        <div className={styles.featureActions}>
          <Link href={storyPath(story)} className={styles.view}>View story</Link>
          <button type="button" className={styles.save} aria-label={saved ? `Remove ${story.title} from My Shelf` : `Save ${story.title} to My Shelf`}
            aria-pressed={saved} onClick={toggleSaved}>
            <Bookmark key={saved ? 'saved' : 'unsaved'} className={styles.bookmarkIcon} size={15} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
            {saved ? 'Saved' : 'Save'}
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

export function CategoryFeaturedStory({ stories, category }: {
  stories: StoryItem[];
  category: DisplayMediaCategory | 'manhua';
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pointerInside, setPointerInside] = useState(false);
  const [focusInside, setFocusInside] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const interactionPaused = pointerInside || focusInside;
  const featured = useMemo(() => [...new Map(stories.map((item) => [item.id, item])).values()]
    .filter((item) => item.bannerImage || item.coverImage || item.coverFallbackImage).slice(0, 5), [stories]);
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
  const format = category === 'tv' ? 'TV' : category.charAt(0).toUpperCase() + category.slice(1);
  if (!story) return null;
  const detailsHref = storyPath(story);
  const actionHref = detailsHref + '?open=1';
  return (
    <section aria-label={`Featured ${format} story`} className={styles.categoryFeature}
      onPointerEnter={() => setPointerInside(true)} onPointerLeave={() => setPointerInside(false)}
      onFocusCapture={() => setFocusInside(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocusInside(false);
      }}>
      <SafeCoverImage src={story.bannerImage || story.coverImage || story.coverFallbackImage}
        fallbackSrc={story.coverImage || story.coverFallbackImage} alt={story.title} mediaType={story.mediaType}
        variant="backdrop" priority sizes="100vw"
        className={`${styles.categoryFeatureArtwork} !bg-transparent`} />
      <div aria-hidden="true" className={styles.categoryFeatureScrim} />
      <div className="relative w-full min-w-0 px-4 pb-4 pt-14 sm:px-7 sm:pb-6 sm:pt-16 lg:px-9 lg:pb-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#f0c27b] sm:text-xs">Featured {format}</p>
        <h2 className="mt-4 line-clamp-2 font-display text-2xl font-semibold leading-tight text-[#fff6e9] [text-shadow:0_2px_12px_rgba(0,0,0,.45)] sm:text-3xl lg:text-4xl">
          <Link href={detailsHref} className="transition-colors hover:text-[#f0c27b]">{story.title}</Link>
        </h2>
        <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#f3e4d0] sm:text-sm">
          <span>{format}</span>
          {story.year != null && <><span aria-hidden="true">·</span><span>{story.year}</span></>}
          {story.rating != null && <><span aria-hidden="true">·</span><span className="inline-flex items-center gap-1 text-[#f0c27b]"><Star size={12} fill="currentColor" aria-hidden="true" />{story.rating.toFixed(1)}</span></>}
          {story.status !== 'unknown' && <><span aria-hidden="true">·</span><span className="capitalize">{story.status}</span></>}
        </div>
        {story.synopsis && <p className="mt-5 line-clamp-2 max-w-2xl text-sm leading-relaxed text-[#f8ecdd] [text-shadow:0_1px_8px_rgba(0,0,0,.55)] sm:mt-6 sm:text-base">{story.synopsis}</p>}
        <div className="mt-5 flex flex-wrap items-center gap-2 sm:mt-6">
          <Link href={actionHref} className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-accent px-3 py-2 text-xs font-semibold text-bg transition-opacity hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent sm:text-sm">
            {reading ? <BookOpen size={14} aria-hidden="true" /> : <Play size={13} fill="currentColor" aria-hidden="true" />}
            {reading ? 'Read' : 'Watch'}
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
          <Link href={detailsHref} className="inline-flex min-h-9 items-center rounded-md border border-white/25 bg-black/10 px-3 py-2 text-xs font-medium text-[#fff6e9] transition-colors hover:bg-black/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent sm:text-sm">
            View details
          </Link>
        </div>
        {featured.length > 1 && (
          <div className={styles.categoryFeatureNav} aria-label="Featured story navigation">
            <button type="button" aria-label="Previous featured story" onClick={() => step(-1)}><ArrowLeft size={15} aria-hidden="true" /></button>
            <div className={styles.categoryFeatureIndicators} aria-label={`Story ${index + 1} of ${featured.length}`}>
              {featured.map((item, itemIndex) => (
                <button key={item.id} type="button" aria-label={`Show ${item.title}`} aria-current={itemIndex === index ? 'true' : undefined}
                  onClick={() => setSelectedId(item.id)} />
              ))}
            </div>
            <button type="button" aria-label="Next featured story" onClick={() => step(1)}><ArrowRight size={15} aria-hidden="true" /></button>
          </div>
        )}
      </div>
    </section>
  );
}
