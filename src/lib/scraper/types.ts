import type { MediaType, StoryItem } from '@/types/story';

export type ScrapeCategory = MediaType | 'all';

export interface ScrapeOptions {
  category: ScrapeCategory;
  limit: number;
  urls?: string[];
}

export interface AdapterScrapeResult {
  adapter: string;
  items: StoryItem[];
  errors: string[];
}

export interface MetadataScraperAdapter {
  readonly name: string;
  readonly supportedCategories: MediaType[];
  collect(options: ScrapeOptions): Promise<AdapterScrapeResult>;
}
