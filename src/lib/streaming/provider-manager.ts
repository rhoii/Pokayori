import type {
  ProviderSummary,
  ResolvedStreamingResult,
  StreamMediaType,
  StreamingProvider,
  StreamingRequest,
} from './types';
import { ProviderRegistry } from './provider-registry';
import { StreamingCache } from './cache';
import { ProviderHealthMonitor } from './health-monitor';
import { resolveWithFallback } from './fallback-manager';
import { reportPlaybackAvailability } from '@/lib/catalog/availability';
import { getDefaultAnimeProviders, getDefaultMovieTvProviders } from './providers';
import { getStreamingConfig } from './config';

/**
 * Manages independently configurable provider registries for Anime (HLS-only)
 * and Movies/TV (HLS-first CinePro Core + preserved BingeBang fallback).
 */
export class ProviderManager {
  readonly animeRegistry: ProviderRegistry;
  readonly movieTvRegistry: ProviderRegistry;
  readonly cache: StreamingCache;
  readonly health: ProviderHealthMonitor;

  constructor(initialProviders?: StreamingProvider[]) {
    const cfg = getStreamingConfig();
    this.animeRegistry = new ProviderRegistry();
    this.movieTvRegistry = new ProviderRegistry();
    this.cache = new StreamingCache(cfg.cacheTtlMs, cfg.maxCacheEntries);
    this.health = new ProviderHealthMonitor();

    if (initialProviders) {
      for (const provider of initialProviders) {
        this.registerProvider(provider);
      }
    } else {
      for (const p of getDefaultAnimeProviders()) this.animeRegistry.register(p);
      for (const p of getDefaultMovieTvProviders()) this.movieTvRegistry.register(p);
    }
  }

  registerProvider(provider: StreamingProvider): void {
    if (provider.capabilities.anime) {
      this.animeRegistry.register(provider);
    }
    if (provider.capabilities.movies || provider.capabilities.tv) {
      this.movieTvRegistry.register(provider);
    }
  }

  private getAllUniqueProviders(): StreamingProvider[] {
    const seen = new Map<string, StreamingProvider>();
    for (const p of [...this.animeRegistry.listAll(), ...this.movieTvRegistry.listAll()]) {
      if (!seen.has(p.id)) seen.set(p.id, p);
    }
    return Array.from(seen.values()).sort((a, b) => a.priority - b.priority);
  }

  listProviders(mediaType?: StreamMediaType): ProviderSummary[] {
    const providers =
      mediaType === 'anime'
        ? this.animeRegistry.listAll()
        : mediaType === 'movie' || mediaType === 'tv'
          ? this.movieTvRegistry.listAll().filter((p) =>
              mediaType === 'movie' ? p.capabilities.movies : p.capabilities.tv
            )
          : this.getAllUniqueProviders();

    return providers.map((p) => {
      const h = this.health.getHealth(p.id);
      const effectiveHealth = p.enabled
        ? h
        : { status: 'unavailable' as const, checkedAt: Date.now(), reason: 'Not configured or disabled' };
      const primaryFormat: ProviderSummary['primaryFormat'] = p.capabilities.hls
        ? 'HLS'
        : p.capabilities.mp4
          ? 'MP4'
          : 'Embed';

      return {
        id: p.id,
        name: p.name,
        enabled: p.enabled,
        priority: p.priority,
        capabilities: p.capabilities,
        health: effectiveHealth,
        primaryFormat,
      };
    });
  }

  async checkAllHealth(): Promise<ProviderSummary[]> {
    const all = this.getAllUniqueProviders();
    await Promise.all(
      all.map(async (provider) => {
        try {
          const result = await provider.checkHealth();
          this.health.recordCheck(provider.id, result);
        } catch {
          this.health.recordFailure(provider.id, 'Health check failed');
        }
      })
    );
    return this.listProviders();
  }

  async resolveSources(
    request: StreamingRequest,
    signal?: AbortSignal,
    options?: { hlsOnly?: boolean }
  ): Promise<ResolvedStreamingResult> {
    const registry = request.mediaType === 'anime' ? this.animeRegistry : this.movieTvRegistry;
    let eligible = registry.listEligible(request.mediaType);
    if (options?.hlsOnly) {
      eligible = eligible.filter((p) => p.capabilities.hls && !p.capabilities.embedOnly);
    }
    const result = await resolveWithFallback(eligible, request, this.cache, this.health, signal);
    const mediaId = request.anilistId
      ? `anilist-${request.mediaType}-${request.anilistId}`
      : request.tmdbId
        ? `tmdb-${request.mediaType}-${request.tmdbId}`
        : null;
    if (mediaId) {
      const hasPlayable =
        Boolean(result.response?.sources.length) || Boolean(result.response?.embedUrl);
      reportPlaybackAvailability(
        {
          provider: result.response?.provider ?? undefined,
          mediaId,
          mediaType: request.mediaType,
          season: request.season,
          episode: request.episode,
          language: request.preferredLanguage,
        },
        hasPlayable ? 'available' : 'temporarily_unavailable',
        hasPlayable ? undefined : 'No sources returned by active providers.'
      );
    }
    return result;
  }
}

const g = globalThis as typeof globalThis & {
  __pokayoriProviderManagerV5?: ProviderManager;
};

export function getProviderManager(): ProviderManager {
  if (!g.__pokayoriProviderManagerV5) {
    g.__pokayoriProviderManagerV5 = new ProviderManager();
  }
  return g.__pokayoriProviderManagerV5;
}
