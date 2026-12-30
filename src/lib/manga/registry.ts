import { AtsumaruProvider } from './providers/atsumaru';
import { KomgaProvider } from './providers/komga';
import { MangaDexProvider } from './providers/mangadex';
import { MangaKatanaProvider } from './providers/mangakatana';
import { ChapterCatalogCache, isTransientChapterError } from './chapterCatalogCache';
import {
  MangaProviderError,
  type MangaChapterProvider,
  type MangaProviderId,
  type MangaProviderInfo,
  type NormalizedChapterFeed,
  type NormalizedChapterPages,
  type SeriesMatchQuery,
} from './types';

class MangaProviderRegistry {
  private readonly providers = new Map<MangaProviderId, MangaChapterProvider>();
  private readonly matches = new ChapterCatalogCache<Awaited<ReturnType<MangaChapterProvider['matchSeries']>>>(600_000, 1_800_000);
  private readonly feeds = new ChapterCatalogCache<NormalizedChapterFeed>(120_000, 1_800_000);

  constructor() {
    this.register(new MangaDexProvider());
    this.register(new AtsumaruProvider());
    this.register(new KomgaProvider());
    this.register(new MangaKatanaProvider());
  }

  register(provider: MangaChapterProvider): void {
    this.providers.set(provider.info.id, provider);
  }

  listProviders(enabledOnly = false): MangaProviderInfo[] {
    return [...this.providers.values()]
      .map((p) => p.info)
      .filter((info) => !enabledOnly || info.enabled)
      .sort((a, b) => a.priority - b.priority);
  }

  getProvider(id: MangaProviderId = 'mangakatana'): MangaChapterProvider {
    const provider = this.providers.get(id);
    if (!provider || !provider.info.enabled) {
      throw new MangaProviderError('NOT_FOUND', `Manga provider "${id}" is unavailable.`, 404);
    }
    return provider;
  }

  async resolveSeriesChapters(
    query: SeriesMatchQuery,
    options: { providerId?: MangaProviderId; language?: string; offset?: number; limit?: number; onTiming?: (name: string, ms: number) => void } = {},
    signal?: AbortSignal
  ): Promise<NormalizedChapterFeed> {
    const provider = this.getProvider(options.providerId ?? 'mangakatana');
    const matchStart = performance.now();
    // Shared work has its own deadline so one disconnected client cannot cancel another.
    const deadline = () => AbortSignal.timeout(30_000);
    const series = await this.matches.get(JSON.stringify([provider.info.id, query]),
      () => provider.matchSeries(query, deadline()), value => value !== null, isTransientChapterError);
    options.onTiming?.('match', performance.now() - matchStart);
    signal?.throwIfAborted();
    if (!series) {
      return {
        provider: provider.info,
        series: null,
        chapters: [],
        total: 0,
        offset: options.offset ?? 0,
        more: false,
      };
    }
    const feedStart = performance.now();
    const feed = await this.feeds.get(JSON.stringify([provider.info.id, series.seriesId, options.language ?? 'en', options.offset ?? 0, options.limit ?? 100]),
      () => provider.getChapters(series, options, deadline()), value => value.chapters.length > 0, isTransientChapterError);
    options.onTiming?.('chapters', performance.now() - feedStart);
    signal?.throwIfAborted();
    return feed;
  }

  async resolveChapterPages(
    chapterId: string,
    providerId: MangaProviderId = 'mangakatana',
    signal?: AbortSignal,
    options?: { bypassCache?: boolean }
  ): Promise<NormalizedChapterPages> {
    const provider = this.getProvider(providerId);
    return provider.getChapterPages(chapterId, signal, options);
  }
}

const globalForManga = globalThis as typeof globalThis & {
  __pokayoriMangaRegistryV10?: MangaProviderRegistry;
};

export function getMangaRegistry(): MangaProviderRegistry {
  if (!globalForManga.__pokayoriMangaRegistryV10) {
    globalForManga.__pokayoriMangaRegistryV10 = new MangaProviderRegistry();
  }
  return globalForManga.__pokayoriMangaRegistryV10;
}
