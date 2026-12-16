import type { MediaType } from '@/types/story';

export const TABS = [
  { id: 'all', label: 'All Stories' },
  { id: 'watch', label: 'Watch' },
  { id: 'read', label: 'Read' },
] as const;
export type CatalogTab = typeof TABS[number]['id'];

export function getTab(value: string | null): CatalogTab {
  return value === 'watch' || value === 'read' ? value : 'all';
}

export function matchesTab(tab: CatalogTab, media: MediaType | 'all') {
  if (media === 'all' || tab === 'all') return true;
  const readable = media === 'manga' || media === 'manhwa';
  return tab === 'read' ? readable : !readable;
}

export const MEDIA_OPTIONS: { value: MediaType | 'all'; label: string }[] = [
  { value: 'all', label: 'All Formats' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'TV Series' },
  { value: 'anime', label: 'Anime' },
  { value: 'manga', label: 'Manga' },
  { value: 'manhwa', label: 'Manhwa' },
];

