'use client';

import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ShelfEntry } from '@/types/story';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import type { DisplayMediaCategory } from '@/lib/catalog/classification';
import { ContinueCard } from './ContinueCard';

export function ContinueShelf({ entries, cover, formats, onComplete, onRemoveContinue, onRemoveShelf }: {
  entries: ShelfEntry[];
  cover: (entry: ShelfEntry) => string | null;
  formats: Record<string, DisplayMediaCategory>;
  onComplete: (id: string) => void;
  onRemoveContinue: (id: string) => void;
  onRemoveShelf: (id: string) => void;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const { canScrollLeft, canScrollRight } = useScrollEdges(rail, [entries.length]);
  const scroll = (direction: number) => {
    const el = rail.current;
    if (!el) return;
    el.scrollBy({ left: direction * Math.max(1, el.clientWidth * .8),
      behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  };
  return <section aria-label="Continue watching and reading" className="shelf-continue">
    <div className="shelf-continue-heading">
      <h2 className="font-display text-xl font-semibold text-ink">Continue</h2>
      {(canScrollLeft || canScrollRight) && <div className="shelf-continue-arrows">
        <button type="button" aria-label="Scroll Continue left" disabled={!canScrollLeft} onClick={() => scroll(-1)}><ChevronLeft size={17} /></button>
        <button type="button" aria-label="Scroll Continue right" disabled={!canScrollRight} onClick={() => scroll(1)}><ChevronRight size={17} /></button>
      </div>}
    </div>
    <div ref={rail} className="shelf-continue-list" tabIndex={0} aria-label="Continue stories"
      onKeyDown={event => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault(); scroll(event.key === 'ArrowLeft' ? -1 : 1);
        }
      }}>
      {entries.map(entry => <ContinueCard key={entry.storyId} entry={entry} coverUrl={cover(entry)}
        format={formats[entry.storyId]} onComplete={() => onComplete(entry.storyId)}
        onRemoveContinue={() => onRemoveContinue(entry.storyId)} onRemoveShelf={() => onRemoveShelf(entry.storyId)} />)}
    </div>
  </section>;
}
