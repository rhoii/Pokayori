import type { StreamMediaType, StreamingProvider } from './types';

export class ProviderRegistry {
  private readonly providers = new Map<string, StreamingProvider>();

  register(provider: StreamingProvider): void {
    this.providers.set(provider.id, provider);
  }

  unregister(providerId: string): void {
    this.providers.delete(providerId);
  }

  get(providerId: string): StreamingProvider | undefined {
    return this.providers.get(providerId);
  }

  listAll(): StreamingProvider[] {
    return Array.from(this.providers.values()).sort((a, b) => a.priority - b.priority);
  }

  listEligible(mediaType: StreamMediaType): StreamingProvider[] {
    return this.listAll().filter((p) => {
      if (!p.enabled) return false;
      if (mediaType === 'movie') return p.capabilities.movies;
      if (mediaType === 'tv') return p.capabilities.tv;
      return p.capabilities.anime;
    });
  }

  clear(): void {
    this.providers.clear();
  }
}
