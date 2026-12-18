import { dedupeInFlight } from '@/lib/media/providerHealth';
import type { MediaType, StoryItem } from '@/types/story';

export type AvailabilityStatus =
  | 'available'
  | 'unavailable'
  | 'temporarily_unavailable'
  | 'unknown'
  | 'upcoming';

export interface AvailabilityResult {
  status: AvailabilityStatus;
  provider: string | null;
  verifiedByProvider: boolean;
  reason?: string;
  checkedAt: number;
  expiresAt: number;
}

export interface AvailabilityQuery {
  provider?: string;
  mediaId: string;
  mediaType: MediaType;
  season?: number;
  episode?: number;
  language?: string;
  chapter?: string | number;
}

const POSITIVE_TTL_MS = 15 * 60_000;
const NEGATIVE_TTL_MS = 30 * 60_000;
const TEMP_FAILURE_TTL_MS = 3 * 60_000;
const MAX_CACHE_ENTRIES = 2000;

const g = globalThis as typeof globalThis & {
  __pokayoriAvailabilityCache?: Map<string, AvailabilityResult>;
};

const availabilityCache = (g.__pokayoriAvailabilityCache ??= new Map<string, AvailabilityResult>());

export function buildAvailabilityCacheKey(q: AvailabilityQuery): string {
  return [
    q.provider ?? 'any',
    q.mediaType,
    q.mediaId,
    q.season ?? '',
    q.episode ?? '',
    q.language ?? '',
    q.chapter ?? '',
  ].join(':');
}

function setCachedAvailability(key: string, value: AvailabilityResult): void {
  if (availabilityCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = availabilityCache.keys().next().value;
    if (oldest) availabilityCache.delete(oldest);
  }
  availabilityCache.set(key, value);
}

export function getCachedAvailability(q: AvailabilityQuery): AvailabilityResult | null {
  const key = buildAvailabilityCacheKey(q);
  const hit = availabilityCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    availabilityCache.delete(key);
    return null;
  }
  return hit;
}

export function clearAvailabilityCache(): void {
  availabilityCache.clear();
}

/**
 * Updates availability from a trusted provider/playback outcome.
 * Transient failures use a short 3-minute cooldown so a single user's
 * connection hiccup never permanently blacklists a title.
 */
export function reportPlaybackAvailability(
  query: AvailabilityQuery,
  status: Extract<AvailabilityStatus, 'available' | 'unavailable' | 'temporarily_unavailable'>,
  reason?: string
): AvailabilityResult {
  const now = Date.now();
  const ttl =
    status === 'available'
      ? POSITIVE_TTL_MS
      : status === 'temporarily_unavailable'
        ? TEMP_FAILURE_TTL_MS
        : NEGATIVE_TTL_MS;

  const record: AvailabilityResult = {
    status,
    provider: query.provider ?? null,
    verifiedByProvider: true,
    reason,
    checkedAt: now,
    expiresAt: now + ttl,
  };
  setCachedAvailability(buildAvailabilityCacheKey(query), record);
  return record;
}

function isUpcomingStory(story: StoryItem): boolean {
  if (story.status === 'upcoming') return true;
  if (story.releaseDate) {
    const ms = Date.parse(story.releaseDate);
    if (Number.isFinite(ms) && ms > Date.now()) return true;
  }
  return false;
}

function isUnverifiedObscureTmdb(story: StoryItem): boolean {
  if (story.source !== 'tmdb') return false;
  if (/talk show|variety|stand-up|standup|cabaret|special/i.test(`${story.title} ${story.synopsis}`)) {
    return true;
  }
  if (story.rating === null) return true;
  if (typeof story.voteCount === 'number' && story.voteCount < 40) return true;
  if (story.voteCount == null && typeof story.popularity === 'number' && story.popularity < 12) {
    return true;
  }
  return false;
}

/**
 * Evaluates discovery availability synchronously using cached provider
 * results + honest metadata signals (never treating unknown titles as available).
 */
export function evaluateDiscoveryAvailability(story: StoryItem): AvailabilityResult {
  const now = Date.now();
  if (isUpcomingStory(story)) {
    return {
      status: 'upcoming',
      provider: null,
      verifiedByProvider: false,
      reason: 'Title has not been released yet.',
      checkedAt: now,
      expiresAt: now + POSITIVE_TTL_MS,
    };
  }

  const directCached = getCachedAvailability({ mediaId: story.id, mediaType: story.mediaType });
  if (directCached) return directCached;

  if (story.mediaType === 'movie' || story.mediaType === 'tv') {
    const bingeCached = getCachedAvailability({
      provider: 'bingebang',
      mediaId: story.id,
      mediaType: story.mediaType,
    });
    if (bingeCached) return bingeCached;
    if (isUnverifiedObscureTmdb(story)) {
      return {
        status: 'unknown',
        provider: 'bingebang',
        verifiedByProvider: false,
        reason: 'Embed providers cannot verify obscure TMDB titles before playback.',
        checkedAt: now,
        expiresAt: now + TEMP_FAILURE_TTL_MS,
      };
    }
    return {
      status: 'available',
      provider: 'bingebang',
      verifiedByProvider: false,
      checkedAt: now,
      expiresAt: now + POSITIVE_TTL_MS,
    };
  }

  // Anime, Donghua, Manga, Manhwa: require rating/synopsis/cover backing for catalog-level discovery
  if (!story.coverImage || story.rating === null) {
    return {
      status: 'unknown',
      provider: null,
      verifiedByProvider: false,
      checkedAt: now,
      expiresAt: now + TEMP_FAILURE_TTL_MS,
    };
  }

  return {
    status: 'available',
    provider: story.mediaType === 'anime' ? 'anime-hls' : 'mangakatana',
    verifiedByProvider: false,
    checkedAt: now,
    expiresAt: now + POSITIVE_TTL_MS,
  };
}

export function isDiscoveryEligible(story: StoryItem): boolean {
  return evaluateDiscoveryAvailability(story).status === 'available';
}

/**
 * Bounded-concurrency async provider verification for specific episodes or chapters
 * (used for Latest Updates / featured verification without overloading providers).
 */
export async function verifyItemAvailabilityWithProvider(
  story: StoryItem,
  options: {
    episode?: number;
    chapter?: string | number;
    timeoutMs?: number;
    checkAnime?: (story: StoryItem, episode: number, signal: AbortSignal) => Promise<boolean | null>;
    checkManga?: (story: StoryItem, chapter: string | number | undefined, signal: AbortSignal) => Promise<boolean | null>;
  } = {}
): Promise<AvailabilityResult> {
  if (isUpcomingStory(story)) {
    return evaluateDiscoveryAvailability(story);
  }

  const query: AvailabilityQuery = {
    mediaId: story.id,
    mediaType: story.mediaType,
    episode: options.episode,
    chapter: options.chapter,
  };
  const cached = getCachedAvailability(query);
  if (cached) return cached;

  const key = buildAvailabilityCacheKey(query);
  return dedupeInFlight(`avail:${key}`, async () => {
    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? 3000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const now = Date.now();

    try {
      if (story.mediaType === 'anime' && options.checkAnime) {
        const ok = await options.checkAnime(story, options.episode ?? 1, controller.signal);
        if (ok === true) {
          return reportPlaybackAvailability(query, 'available');
        }
        if (ok === false) {
          return reportPlaybackAvailability(query, 'unavailable', 'Episode not found on active anime providers.');
        }
      } else if ((story.mediaType === 'manga' || story.mediaType === 'manhwa') && options.checkManga) {
        const ok = await options.checkManga(story, options.chapter, controller.signal);
        if (ok === true) {
          return reportPlaybackAvailability(query, 'available');
        }
        if (ok === false) {
          return reportPlaybackAvailability(query, 'unavailable', 'Chapter not found on active reading providers.');
        }
      }
      return evaluateDiscoveryAvailability(story);
    } catch {
      const temp: AvailabilityResult = {
        status: 'temporarily_unavailable',
        provider: null,
        verifiedByProvider: false,
        reason: 'Provider verification timed out.',
        checkedAt: now,
        expiresAt: now + TEMP_FAILURE_TTL_MS,
      };
      setCachedAvailability(key, temp);
      return temp;
    } finally {
      clearTimeout(timer);
    }
  });
}

/**
 * Runs async tasks with bounded concurrency (default 4).
 */
export async function runWithBoundedConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current]);
    }
  });
  await Promise.all(runners);
  return results;
}
