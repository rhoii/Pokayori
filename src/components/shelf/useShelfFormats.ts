'use client';

import { useEffect, useRef, useState } from 'react';
import { classifyDisplayCategory, type DisplayMediaCategory } from '@/lib/catalog/classification';
import type { ShelfEntry, StoryItem } from '@/types/story';

export function useShelfFormats(entries: ShelfEntry[], overrides: Record<string, DisplayMediaCategory>, mounted: boolean) {
  const [resolved, setResolved] = useState<Record<string, DisplayMediaCategory>>({});
  const checked = useRef(new Set<string>());
  useEffect(() => {
    if (!mounted) return;
    const missing = entries.filter(entry => entry.mediaType === 'anime' && !entry.displayCategory &&
      !overrides[entry.storyId] && !checked.current.has(entry.storyId));
    if (!missing.length) return;
    const controller = new AbortController();
    const resolve = async () => {
      let index = 0;
      const worker = async () => {
        while (!controller.signal.aborted && index < missing.length) {
          const entry = missing[index++];
          try {
            const response = await fetch('/api/story/' + encodeURIComponent(entry.storyId), { signal: controller.signal });
            if (response.ok) {
              const data = await response.json() as { story?: StoryItem };
              if (data.story?.id === entry.storyId && data.story.mediaType === 'anime' && !controller.signal.aborted) {
                const category = classifyDisplayCategory(data.story);
                setResolved(prev => ({ ...prev, [entry.storyId]: category }));
              }
            }
          } catch {}
          if (!controller.signal.aborted) checked.current.add(entry.storyId);
        }
      };
      await Promise.all(Array.from({ length: Math.min(4, missing.length) }, worker));
    };
    void resolve();
    return () => controller.abort();
  }, [entries, overrides, mounted]);
  return { ...resolved, ...overrides };
}
