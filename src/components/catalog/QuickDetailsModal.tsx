'use client';
import { storyPath } from '@/lib/catalog/storyUrl';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { ArrowRight, BookOpen, Bookmark, Play, Star, X } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { useShelf } from '@/lib/store/shelfStore';
import type { StoryItem } from '@/types/story';

const FORMAT = { movie: 'Film', tv: 'Series', anime: 'Anime', manga: 'Manga', manhwa: 'Manhwa' };
const STATUS = { ongoing: 'Ongoing', completed: 'Completed', upcoming: 'Upcoming', hiatus: 'Hiatus', cancelled: 'Cancelled', unknown: '' };

function cleanModalSynopsis(text?: string | null): string {
  if (!text) return '';
  return text.replace(/\s*\(Source:[^)]*\)\s*$/i, '').trim();
}

export function QuickDetailsModal({ story, onClose }: { story: StoryItem | null; onClose: () => void }) {
  const { getEntry, mounted, upsertFromStory, removeEntry } = useShelf();
  const cache = useRef(new Map<string, StoryItem>());
  const [detail, setDetail] = useState<StoryItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setDetail(null);
    setFailed(false);
    setLoading(false);
    if (!story) return;
    const cached = cache.current.get(story.id);
    if (cached) { setDetail(cached); return; }
    if (story.bannerImage && story.synopsis && story.genres.length) return;
    const controller = new AbortController();
    setLoading(true);
    fetch('/api/story/' + encodeURIComponent(story.id), { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Details unavailable');
        return response.json() as Promise<{ story?: StoryItem }>;
      })
      .then(data => {
        if (controller.signal.aborted) return;
        if (!data.story || data.story.id !== story.id) throw new Error('Details unavailable');
        cache.current.set(story.id, data.story);
        setDetail(data.story);
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [story]);

  const item = detail?.id === story?.id ? detail : story;
  const saved = Boolean(item && mounted && getEntry(item.id));
  const watchable = item && item.mediaType !== 'manga' && item.mediaType !== 'manhwa';
  const toggle = () => {
    if (!item) return;
    if (saved) removeEntry(item.id);
    else upsertFromStory(item, 'plan_to');
  };

  if (!story || typeof document === 'undefined') return null;
  const cleanedSynopsis = cleanModalSynopsis(item?.synopsis);

  return createPortal(<Modal open={Boolean(story)} onClose={onClose} ariaLabel="Quick details" maxWidthClass="max-w-[600px]"
    panelClassName="quick-details-panel">
    {item && <>
      <div className="quick-details-hero">
        {(item.bannerImage || item.coverImage) && <SafeCoverImage src={item.bannerImage || item.coverImage}
          fallbackSrc={item.coverImage} alt="" mediaType={item.mediaType}
          variant="featured" className="quick-details-backdrop" />}
        <div className="quick-details-shade" />
        <button type="button" className="quick-details-close" aria-label="Close quick details" onClick={onClose}><X size={18} /></button>
        <div className="quick-details-heading">
          <div className="quick-details-poster"><SafeCoverImage src={item.coverImage} alt="" mediaType={item.mediaType}
            variant="poster" className="h-full w-full object-cover" /></div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <h2 className="font-display text-2xl font-semibold leading-[1.14] tracking-[-0.02em] text-ink sm:text-[2rem]">{item.title}</h2>
            {item.nativeTitle && item.nativeTitle !== item.title && (
              <p className="truncate text-xs text-muted sm:text-[13px]">{item.nativeTitle}</p>
            )}
            <div className="quick-details-meta">
              {typeof item.rating === 'number' && (
                <>
                  <span className="inline-flex items-center gap-1 font-semibold text-accent tabular-nums">
                    <Star size={12} fill="currentColor" aria-hidden="true" /> {item.rating.toFixed(1)}
                  </span>
                  <span aria-hidden="true" className="opacity-40">·</span>
                </>
              )}
              {item.year && (
                <>
                  <span className="tabular-nums">{item.year}</span>
                  <span aria-hidden="true" className="opacity-40">·</span>
                </>
              )}
              <span>{FORMAT[item.mediaType]}</span>
              {STATUS[item.status] && (
                <>
                  <span aria-hidden="true" className="opacity-40">·</span>
                  <span>{STATUS[item.status]}</span>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      <div className="quick-details-content">
        {loading && !cleanedSynopsis && <div role="status" aria-label="Loading details" className="space-y-2">
          <div className="pk-shimmer h-4 w-full rounded bg-elevated" />
          <div className="pk-shimmer h-4 w-4/5 rounded bg-elevated" />
        </div>}
        {failed && <p role="status" className="text-sm text-muted">Additional details are unavailable right now.</p>}
        {cleanedSynopsis && <p className="quick-details-synopsis">{cleanedSynopsis}</p>}
        {item.genres.length > 0 && <ul className="quick-details-genres" aria-label="Genres">
          {item.genres.slice(0, 5).map(genre => <li key={genre}>{genre}</li>)}
        </ul>}
        <div className="quick-details-actions">
          <Link href={storyPath(item) + '?open=1'} onClick={onClose}
            className="quick-details-primary inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-all duration-150 sm:flex-none">
            {watchable ? <Play size={14} fill="currentColor" aria-hidden="true" /> : <BookOpen size={15} aria-hidden="true" />} {watchable ? 'Watch' : 'Read'}
          </Link>
          <button type="button" className="quick-details-secondary inline-flex h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium transition-all duration-150"
            aria-pressed={saved} onClick={toggle}>
            <Bookmark size={14} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" /> {saved ? 'Saved' : 'Save'}
          </button>
          <Link href={storyPath(item)} onClick={onClose}
            className="quick-details-story-link">
            <span>View Story</span>
            <ArrowRight size={14} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </>}
  </Modal>, document.body);
}
