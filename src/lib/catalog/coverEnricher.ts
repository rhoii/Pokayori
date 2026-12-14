import { CURATED_STORIES } from '@/data/curatedCatalog';
import { sanitizeExternalUrl } from '@/lib/utils/sanitize';
import type { StoryItem } from '@/types/story';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const ANILIST_ID_MAP: Record<string, number> = {
  'frieren-anime': 154587,
  'frieren-manga': 118586,
  'solo-leveling-anime': 151807,
  'solo-leveling-manhwa': 105398,
  'look-back-movie': 174788,
  'look-back-manga': 136928,
  'a-silent-voice-movie': 20954,
  'a-silent-voice-manga': 85135,
  'tower-of-god-anime': 115230,
  'tower-of-god-manhwa': 85143,
  'oldboy-manga': 31036,
  'spirited-away-movie': 199,
  'laid-back-camp-anime': 98444,
  'mushishi-anime': 457,
  'apothecary-diaries-anime': 161645,
  'yotsuba-manga': 30104,
  'witch-hat-atelier-manga': 98263,
  'omniscient-reader-manhwa': 119257,
  'seasons-of-blossom-manhwa': 128011,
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
      id
      coverImage { extraLarge large }
      bannerImage
    }
  }
}
`;

interface ArtPatch {
  coverImage: string | null;
  bannerImage: string | null;
}

const ENRICH_TTL_MS = 30 * 60 * 1000;
let cachedStories: StoryItem[] | null = null;
let cachedExpiresAt = 0;

export function clearEnrichedCache() {
  cachedStories = null;
  cachedExpiresAt = 0;
}

async function fetchAniListArt(): Promise<Map<number, ArtPatch>> {
  const result = new Map<number, ArtPatch>();
  const ids = Object.values(ANILIST_ID_MAP);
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
          media?: Array<{
            id: number;
            coverImage?: { extraLarge?: string | null; large?: string | null } | null;
            bannerImage?: string | null;
          }>;
        };
      };
    };

    for (const node of json.data?.Page?.media ?? []) {
      result.set(node.id, {
        coverImage: sanitizeExternalUrl(node.coverImage?.extraLarge ?? node.coverImage?.large),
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
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) return result;

  const entries = Object.values(TMDB_ID_MAP);
  await Promise.all(
    entries.map(async (tmdbId) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch(
          `https://api.themoviedb.org/3/movie/${tmdbId}?api_key=${encodeURIComponent(apiKey)}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const json = (await res.json()) as {
          poster_path?: string | null;
          backdrop_path?: string | null;
        };
        result.set(tmdbId, {
          coverImage: json.poster_path
            ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w500${json.poster_path}`)
            : null,
          bannerImage: json.backdrop_path
            ? sanitizeExternalUrl(`https://image.tmdb.org/t/p/w1280${json.backdrop_path}`)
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
  if (cachedStories && cachedExpiresAt > Date.now()) {
    return cachedStories;
  }

  // Skip external network calls during Vitest unit tests unless mocked
  if (process.env.VITEST) {
    return CURATED_STORIES;
  }

  const [aniListArt, tmdbArt] = await Promise.all([fetchAniListArt(), fetchTmdbArt()]);

  const enriched = CURATED_STORIES.map((story) => {
    const aniId = ANILIST_ID_MAP[story.id];
    const tmdbId = TMDB_ID_MAP[story.id];
    const patch = (aniId ? aniListArt.get(aniId) : undefined) ?? (tmdbId ? tmdbArt.get(tmdbId) : undefined);

    if (!patch) return story;
    return {
      ...story,
      coverImage: patch.coverImage ?? story.coverImage,
      bannerImage: patch.bannerImage ?? story.bannerImage,
    };
  });

  if (aniListArt.size > 0 || tmdbArt.size > 0) {
    cachedStories = enriched;
    cachedExpiresAt = Date.now() + ENRICH_TTL_MS;
  }

  return enriched;
}
