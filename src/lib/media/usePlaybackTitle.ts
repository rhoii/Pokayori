'use client';

import { useEffect } from 'react';

export function usePlaybackTitle(title: string) {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    return () => {
      // Leave a newer route's metadata alone if navigation has already completed.
      if (document.title === title) document.title = previous;
    };
  }, [title]);
}
