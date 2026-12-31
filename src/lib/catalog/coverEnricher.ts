import { normalizeAniListMedia, type AniListMediaNode } from '@/lib/api/anilist';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { dedupeInFlight } from '@/lib/media/providerHealth';
import { sanitizeExternalUrl } from '@/lib/utils/sanitize';
import type { StoryItem } from '@/types/story';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const ANILIST_ID_MAP: Record<string, number> = {
  'frieren-anime': 154587,
  'frieren-manga': 118586,
  'solo-leveling-anime': 151807,
  'solo-leveling-manhwa': 105398,
  'look-back-movie': 174788,
  'look-back-manga': 136807,
  'a-silent-voice-movie': 20954,
  'a-silent-voice-manga': 85135,
  'tower-of-god-anime': 115230,
  'tower-of-god-manhwa': 85143,
  'oldboy-manga': 31929,
  'spirited-away-movie': 199,
  'laid-back-camp-anime': 98444,
  'mushishi-anime': 457,
  'apothecary-diaries-anime': 161645,
  'yotsuba-manga': 30104,
  'witch-hat-atelier-manga': 98263,
  'omniscient-reader-manhwa': 119257,
  'seasons-of-blossom-manhwa': 121565,
  'bastard-manhwa': 86964,
  'the-horizon-manhwa': 100568,
};

const TMDB_ID_MAP: Record<string, number> = {
  'oldboy-movie': 670,
  'parasite-movie': 496243,
  'past-lives-movie': 666277,
};

const BATCH_ANILIST_QUERY = `
query ($ids: [Int]) {
  Page(page: 1, perPage: 50) {
    media(id_in: $ids) {
      id type status episodes chapters countryOfOrigin
      coverImage { extraLarge large }
      bannerImage
    }
  }
}
`;

interface ArtPatch {
  release?: Pick<StoryItem, 'status' | 'totalUnits' | 'unitLabel'>;
  coverImage: string | null;
  bannerImage: string | null;
}

const ENRICH_TTL_MS = 30 * 60 * 1000;
const PARTIAL_ENRICH_TTL_MS = 60 * 1000;
const gEnrich = globalThis as typeof globalThis & {
  __pokayoriEnrichedCatalog?: StoryItem[] | null;
  __pokayoriEnrichedExpiresAt?: number;
};

export function clearEnrichedCache() {
  gEnrich.__pokayoriEnrichedCatalog = null;
  gEnrich.__pokayoriEnrichedExpiresAt = 0;
}

export async function fetchAniListArt(ids = Object.values(ANILIST_ID_MAP)): Promise<Map<number, ArtPatch>> {
  const result = new Map<number, ArtPatch>();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: BATCH_ANILIST_QUERY, variables: { ids } }),
      signal: controller.signal,
    });
    if (!res.ok) return result;

    const json = (await res.json()) as {
      data?: {
        Page?: {
          media?: Array<AniListMediaNode & {
            id: number;
            coverImage?: { extraLarge?: string | null; large?: string | null } | null;
            bannerImage?: string | null;
          }>;
        };
      };
    };

    for (const node of json.data?.Page?.media ?? []) {
      const { status, totalUnits, unitLabel } = normalizeAniListMedia(node);
      result.set(node.id, {
        release: { status, totalUnits, unitLabel },
        coverImage: sanitizeExternalUrl(node.coverImage?.extraLarge) ?? sanitizeExternalUrl(node.coverImage?.large),
        bannerImage: sanitizeExternalUrl(node.bannerImage),
      });
    }
  } catch {
    // Offline or rate-limited — gracefully fall back to static URLs
  } finally {
    clearTimeout(timer);
  }
  return result;
}

async function fetchTmdbArt(): Promise<Map<number, ArtPatch>> {
  const result = new Map<number, ArtPatch>();
  const token = process.env.TMDB_ACCESS_TOKEN?.trim() || process.env.TMDB_API_KEY?.trim();
  if (!token) return result;

  const isBearer = token.startsWith('eyJ') || Boolean(process.env.TMDB_ACCESS_TOKEN?.trim());
  const entries = Object.values(TMDB_ID_MAP);
  await Promise.all(
    entries.map(async (tmdbId) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const url = isBearer
          ? `https://api.themoviedb.org/3/movie/${tmdbId}`
          : `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${encodeURIComponent(token)}`;
        const res = await fetch(url, {
          headers: isBearer
            ? { Authorization: `Bearer ${token}`, Accept: 'application/json' }
            : { Accept: 'application/json' },
          signal: controller.signal,
        });
        if (!res.ok) return;
        const json = (await res.json()) as {
          poster_path?: string | null;
          backdrop_path?: string | null;
        };
        result.set(tmdbId, {
          coverImage: json.poster_path
            ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w780${json.poster_path}`)
            : null,
          bannerImage: json.backdrop_path
            ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/original${json.backdrop_path}`)
            : null,
        });
      } catch {
        // Ignore individual movie timeout
      } finally {
        clearTimeout(timer);
      }
    })
  );

  return result;
}

/**
 * Returns CURATED_STORIES enriched with live, verified poster & banner URLs
 * from AniList GraphQL (no key needed) and TMDB (when TMDB_API_KEY is set).
 */
export async function getEnrichedCuratedStories(): Promise<StoryItem[]> {
  if (gEnrich.__pokayoriEnrichedCatalog && (gEnrich.__pokayoriEnrichedExpiresAt ?? 0) > Date.now()) {
    return gEnrich.__pokayoriEnrichedCatalog;
  }

  // Skip external network calls during Vitest unit tests unless mocked
  if (process.env.VITEST) {
    return CURATED_STORIES;
  }

  return dedupeInFlight('curated:enrich', async () => {
    const [aniListArt, tmdbArt] = await Promise.all([fetchAniListArt(), fetchTmdbArt()]);

    const enriched = CURATED_STORIES.map((story) => {
      const aniId = ANILIST_ID_MAP[story.id];
      const tmdbId = TMDB_ID_MAP[story.id];
      const patch = (aniId ? aniListArt.get(aniId) : undefined) ?? (tmdbId ? tmdbArt.get(tmdbId) : undefined);

      if (!patch) return story;
      return {
        ...story,
        ...(patch.release && patch.release.unitLabel === story.unitLabel && patch.release.status !== 'unknown'
          ? patch.release : {}),
        coverImage: patch.coverImage ?? story.coverImage,
        bannerImage: patch.bannerImage ?? story.bannerImage,
      };
    });

    const hasTmdbCreds = Boolean(
      process.env.TMDB_ACCESS_TOKEN?.trim() || process.env.TMDB_API_KEY?.trim()
    );
    const tmdbHealthy = !hasTmdbCreds || tmdbArt.size > 0;
    const aniHealthy = aniListArt.size > 0;

    if (aniHealthy || tmdbArt.size > 0) {
      gEnrich.__pokayoriEnrichedCatalog = enriched;
      gEnrich.__pokayoriEnrichedExpiresAt =
        Date.now() + (aniHealthy && tmdbHealthy ? ENRICH_TTL_MS : PARTIAL_ENRICH_TTL_MS);
    }

    return enriched;
  });
}
