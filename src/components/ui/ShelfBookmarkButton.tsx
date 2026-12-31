'use client';

import { Bookmark } from 'lucide-react';
import type { MouseEventHandler } from 'react';

export function ShelfBookmarkButton({ title, saved, onClick, inline = false, tabIndex, className = '' }: {
  title: string;
  saved: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
  inline?: boolean;
  tabIndex?: number;
  className?: string;
}) {
  const baseClass = inline ? 'shelf-bookmark shelf-bookmark-inline' : 'shelf-bookmark shelf-bookmark-cover';
  return (
    <button
      type="button"
      tabIndex={tabIndex}
      className={className ? `${baseClass} ${className}` : baseClass}
      aria-label={saved ? `Remove ${title} from My Shelf` : `Save ${title} to My Shelf`}
      aria-pressed={saved}
      data-tooltip={saved ? 'Saved to My Shelf' : 'Save to My Shelf'}
      onClick={onClick}
    >
      <Bookmark size={15} strokeWidth={2} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
      {inline && <span>{saved ? 'Saved' : 'Save'}</span>}
    </button>
  );
}
