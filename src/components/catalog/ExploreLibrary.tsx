'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bookmark, Star } from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { storyPath } from '@/lib/catalog/storyUrl';
import { classifyDisplayCategory } from '@/lib/catalog/classification';
import { useShelf } from '@/lib/store/shelfStore';
import type { MoodTag, StoryItem } from '@/types/story';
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
