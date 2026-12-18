import { AtsumaruProvider } from './providers/atsumaru';
import { KomgaProvider } from './providers/komga';
import { MangaDexProvider } from './providers/mangadex';
import { MangaKatanaProvider } from './providers/mangakatana';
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
    options: { providerId?: MangaProviderId; language?: string; offset?: number; limit?: number } = {},
    signal?: AbortSignal
  ): Promise<NormalizedChapterFeed> {
    const provider = this.getProvider(options.providerId ?? 'mangakatana');
    const series = await provider.matchSeries(query, signal);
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
    return provider.getChapters(series, options, signal);
  }

  async resolveChapterPages(
    chapterId: string,
    providerId: MangaProviderId = 'mangakatana',
    signal?: AbortSignal
  ): Promise<NormalizedChapterPages> {
    const provider = this.getProvider(providerId);
    return provider.getChapterPages(chapterId, signal);
  }
}

const globalForManga = globalThis as typeof globalThis & {
  __pokayoriMangaRegistryV9?: MangaProviderRegistry;
};

export function getMangaRegistry(): MangaProviderRegistry {
  if (!globalForManga.__pokayoriMangaRegistryV9) {
    globalForManga.__pokayoriMangaRegistryV9 = new MangaProviderRegistry();
  }
  return globalForManga.__pokayoriMangaRegistryV9;
}
