'use client';

import { Bookmark } from 'lucide-react';
import type { MouseEventHandler } from 'react';

export function ShelfBookmarkButton({ title, saved, onClick, inline = false, tabIndex }: {
  title: string;
  saved: boolean;
  onClick: MouseEventHandler<HTMLButtonElement>;
  inline?: boolean;
  tabIndex?: number;
}) {
  return (
    <button
      type="button"
      tabIndex={tabIndex}
      className={inline ? 'shelf-bookmark shelf-bookmark-inline' : 'shelf-bookmark shelf-bookmark-cover'}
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
