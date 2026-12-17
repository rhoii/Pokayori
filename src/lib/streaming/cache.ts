import type { StreamingRequest, StreamingResponse } from './types';

interface CacheRecord {
  value: StreamingResponse;
  expiresAt: number;
}

const EXPIRY_SAFETY_MARGIN_MS = 30_000;

export class StreamingCache {
  private readonly store = new Map<string, CacheRecord>();
  private readonly inFlight = new Map<string, Promise<StreamingResponse>>();
  private readonly maxEntries: number;
  private readonly defaultTtlMs: number;

  constructor(defaultTtlMs = 5 * 60 * 1000, maxEntries = 200) {
    this.defaultTtlMs = defaultTtlMs;
    this.maxEntries = maxEntries;
  }

  buildKey(providerId: string, req: StreamingRequest): string {
    return JSON.stringify([
      providerId,
      req.mediaType,
      req.tmdbId ?? null,
      req.imdbId ?? null,
      req.anilistId ?? null,
      req.malId ?? null,
      req.title?.trim().toLowerCase() ?? null,
      req.season ?? null,
      req.episode ?? null,
      req.preferredLanguage?.toLowerCase() ?? null,
    ]);
  }

  get(key: string): StreamingResponse | null {
    const rec = this.store.get(key);
    if (!rec) return null;
    const now = Date.now();
    if (rec.expiresAt <= now) {
      this.store.delete(key);
      return null;
    }
    // Never serve cached responses whose signed streams are expired or about to expire
    const hasExpiredSource = rec.value.sources.some(
      (src) => typeof src.expiresAt === 'number' && src.expiresAt <= now + EXPIRY_SAFETY_MARGIN_MS
    );
    if (hasExpiredSource) {
      this.store.delete(key);
      return null;
    }
    return rec.value;
  }

  set(key: string, value: StreamingResponse, ttlMs = this.defaultTtlMs): void {
    if (value.sources.length === 0 && !value.embedUrl) return;
    const now = Date.now();
    let expiresAt = now + ttlMs;

    if (typeof value.expiresAt === 'number') {
      expiresAt = Math.min(expiresAt, value.expiresAt - EXPIRY_SAFETY_MARGIN_MS);
    }
    for (const src of value.sources) {
      if (typeof src.expiresAt === 'number') {
        expiresAt = Math.min(expiresAt, src.expiresAt - EXPIRY_SAFETY_MARGIN_MS);
      }
    }
    if (expiresAt <= now) return;

    if (this.store.size >= this.maxEntries) {
      for (const [k, v] of this.store) {
        if (v.expiresAt <= now) this.store.delete(k);
      }
      if (this.store.size >= this.maxEntries) {
        const oldest = this.store.keys().next().value;
        if (oldest !== undefined) this.store.delete(oldest);
      }
    }

    this.store.set(key, { value, expiresAt });
  }

  async dedupe(key: string, work: () => Promise<StreamingResponse>): Promise<StreamingResponse> {
    const existing = this.inFlight.get(key);
    if (existing) return existing;
    const promise = work().finally(() => {
      this.inFlight.delete(key);
    });
    this.inFlight.set(key, promise);
    return promise;
  }

  clear(): void {
    this.store.clear();
    this.inFlight.clear();
  }
}
