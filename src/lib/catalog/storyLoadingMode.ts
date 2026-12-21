import type { StoryItem } from '@/types/story';

export function storyLoadingMode(
  id: string,
  open: string | string[] | undefined,
  mediaType?: StoryItem['mediaType'],
): 'details' | 'watch' | 'read' {
  if (open !== '1') return 'details';
  const reading = mediaType === 'manga' || mediaType === 'manhwa' ||
    (!mediaType && /(?:^|-)(?:manga|manhwa)(?:-|$)/i.test(id));
  return reading ? 'read' : 'watch';
}
