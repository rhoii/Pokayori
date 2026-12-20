'use client';

import React from 'react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import type { ShelfEntry } from '@/types/story';
import { displayBookDimensions, shelfProgress } from './shelfView';

export function PhysicalBook({ entry, coverUrl, onSelect, readStorage, selected = false, scale = 1 }: {
  entry: ShelfEntry;
  coverUrl: string | null;
  onSelect: (entry: ShelfEntry, anchor?: HTMLButtonElement, keyboard?: boolean) => void;
  readStorage: boolean;
  selected?: boolean;
  scale?: number;
}) {
  const progress = shelfProgress(entry, readStorage);
  const dimensions = displayBookDimensions(entry.storyId);
  return <div className="shelf-book-cell">
    <button type="button" className="shelf-book" aria-label={entry.title + ' - ' + progress.label}
      aria-pressed={selected} aria-haspopup="dialog" aria-controls={selected ? 'shelf-selected-details' : undefined}
      data-binding={dimensions.binding} data-cloth={dimensions.cloth}
      data-selected={selected ? 'true' : undefined}
      style={{ width: Math.round(dimensions.width * scale), height: Math.round(dimensions.height * scale) }}
      onClick={event => onSelect(entry, event.currentTarget, event.detail === 0)}>
      <span className="shelf-book-volume" aria-hidden="true">
        <span className="shelf-book-spine"><span>{entry.title}</span></span>
        <span className="shelf-book-front">
          <SafeCoverImage src={coverUrl} alt="" mediaType={entry.mediaType} className="h-full w-full object-cover" />
        </span>
      </span>
    </button>
  </div>;
}

export function PhysicalBookLarge({ entry, coverUrl }: { entry: ShelfEntry; coverUrl: string | null }) {
  return <div className="shelf-preview-cover">
    <SafeCoverImage src={coverUrl} alt={entry.title} mediaType={entry.mediaType} className="h-full w-full object-contain" />
  </div>;
}
