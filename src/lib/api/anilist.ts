import type { MediaType, MoodTag, StoryItem, StoryRelation, StoryReleaseStatus } from '@/types/story';
import { sanitizeExternalUrl, sanitizeSynopsis } from '@/lib/utils/sanitize';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

export interface AniListMediaNode {
  synonyms?: string[] | null;
  id: number;
  idMal?: number | null;
  type: 'ANIME' | 'MANGA';
  countryOfOrigin?: string | null;
  title?: {
    english?: string | null;
    romaji?: string | null;
    native?: string | null;
  } | null;
  startDate?: { year?: number | null; month?:number|null; day?:number|null } | null;
  status?: string | null;
  averageScore?: number | null;
  coverImage?: { large?: string | null } | null;
  bannerImage?: string | null;
  description?: string | null;
  genres?: string[] | null;
  episodes?: number | null;
  nextAiringEpisode?: { episode?: number | null } | null;
  chapters?: number | null;
  siteUrl?: string | null;
}

function inferMoodsFromGenres(genres: string[]): MoodTag[] {
  const lower = genres.map((g) => g.toLowerCase());
  const moods = new Set<MoodTag>();

  if (lower.includes('slice of life') || lower.includes('comedy')) {
    moods.add('warm-slice-of-life');
    moods.add('rainy-comfort');
  }
  if (lower.includes('thriller') || lower.includes('mystery') || lower.includes('psychological')) {
    moods.add('late-night-thriller');
  }
  if (lower.includes('drama') || lower.includes('romance')) {
    moods.add('bittersweet-beauty');
  }
  if (lower.includes('adventure') || lower.includes('fantasy') || lower.includes('action')) {
    moods.add('grand-adventure');
  }
  if (moods.size === 0) {
    moods.add('rainy-comfort');
  }
  return Array.from(moods);
}

function mapStatus(raw: string | null | undefined): StoryReleaseStatus {
  if (raw === 'FINISHED') return 'completed';
  if (raw === 'NOT_YET_RELEASED') return 'upcoming';
  if (raw === 'RELEASING') return 'ongoing';
  if (raw === 'HIATUS') return 'hiatus';
  if (raw === 'CANCELLED') return 'cancelled';
  return 'unknown';
}

export function normalizeAniListMedia(node: AniListMediaNode): StoryItem {
  const count = node.type === 'ANIME' ? node.episodes : node.chapters;
  const isAnime = node.type === 'ANIME';
  const mediaType: MediaType = isAnime
    ? 'anime'
    : node.countryOfOrigin === 'KR'
      ? 'manhwa'
      : 'manga';

  const title = node.title?.english || node.title?.romaji || node.title?.native || 'Untitled Story';
  const genres = (node.genres ?? []).filter(Boolean);
  const safeSiteUrl = sanitizeExternalUrl(node.siteUrl);

  return {
    id: `anilist-${mediaType}-${node.id}`,
    slug: `anilist-${mediaType}-${node.id}`,
    title,
    malId: node.idMal,
    alternativeTitles: [...new Set([node.title?.romaji, ...(node.synonyms ?? [])].filter((s): s is string => !!s))],
    nativeTitle: node.title?.native ?? null,
    mediaType,
    year: node.startDate?.year ?? null,
    releaseDate: node.startDate?.year && node.startDate.month && node.startDate.day ? [node.startDate.year,String(node.startDate.month).padStart(2,'0'),String(node.startDate.day).padStart(2,'0')].join('-') : null,
    status: mapStatus(node.status),
    rating: typeof node.averageScore === 'number' ? Number((node.averageScore / 10).toFixed(1)) : null,
    coverImage: sanitizeExternalUrl(node.coverImage?.large),
    bannerImage: sanitizeExternalUrl(node.bannerImage),
    synopsis: sanitizeSynopsis(node.description),
    genres,
    moods: inferMoodsFromGenres(genres),
    totalUnits: count && Number.isSafeInteger(count) && count > 0 ? count : null,
    unitLabel: isAnime ? 'eps' : 'ch',
    franchiseId: null,
    externalLinks: safeSiteUrl
      ? [{ label: 'View on AniList', url: safeSiteUrl, kind: 'info' }]
      : [],
    source: 'anilist',
  };
}

const SEARCH_QUERY = `
query ($search: String, $type: MediaType, $country: CountryCode, $perPage: Int, $sort: [MediaSort]) {
  Page(page: 1, perPage: $perPage) {
    media(search: $search, type: $type, countryOfOrigin: $country, sort: $sort, isAdult: false) {
      id
      type
      countryOfOrigin
      idMal synonyms title { english romaji native }
      startDate { year month day }
      status
      averageScore
      coverImage { large }
      bannerImage
      description(asHtml: false)
      genres
      episodes
      chapters
      siteUrl
    }
  }
}
`;

export async function searchAniList(
  query: string,
  mediaFilter?: MediaType,
  discover=false
): Promise<StoryItem[]> {
  if (!query.trim() && !discover) return [];
  if (mediaFilter === 'movie') return [];

  const type = mediaFilter === 'anime' ? 'ANIME' : mediaFilter ? 'MANGA' : undefined;
  const country =
    mediaFilter === 'manhwa' ? 'KR' : mediaFilter === 'manga' ? 'JP' : undefined;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: SEARCH_QUERY,
        variables: { search: query.trim() || undefined, type, country, perPage: discover?18:10, sort: [discover?'TRENDING_DESC':'POPULARITY_DESC'] },
      }),
      signal: controller.signal,
    });

    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: { Page?: { media?: AniListMediaNode[] } };
    };
    const nodes = json.data?.Page?.media ?? [];
    return nodes.map(normalizeAniListMedia);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

const TRENDING_QUERY = `
query ($type: MediaType, $country: CountryCode, $perPage: Int, $sort: [MediaSort], $status: MediaStatus, $startDateGreater: FuzzyDateInt) {
  Page(page: 1, perPage: $perPage) {
    media(type: $type, countryOfOrigin: $country, sort: $sort, status: $status, startDate_greater: $startDateGreater, isAdult: false) {
      id
      type
      countryOfOrigin
      idMal synonyms title { english romaji native }
      startDate { year month day }
      status
      averageScore
      coverImage { large }
      bannerImage
      description(asHtml: false)
      genres
      episodes
      chapters
      siteUrl
    }
  }
}
`;

export async function fetchAniListTrending(
  window: 'day' | 'week' | 'month',
  mediaFilter?: MediaType
): Promise<StoryItem[]> {
  if (mediaFilter === 'movie' || mediaFilter === 'tv') return [];

  const type = mediaFilter === 'anime' ? 'ANIME' : mediaFilter ? 'MANGA' : undefined;
  const country =
    mediaFilter === 'manhwa' ? 'KR' : mediaFilter === 'manga' ? 'JP' : undefined;

  const now = new Date();
  const ninetyDaysAgo = new Date(now.getTime() - 90 * 86_400_000);
  const startDateGreater =
    window === 'month'
      ? Number(
          `${ninetyDaysAgo.getUTCFullYear()}${String(ninetyDaysAgo.getUTCMonth() + 1).padStart(2, '0')}${String(ninetyDaysAgo.getUTCDate()).padStart(2, '0')}`
        )
      : undefined;

  const sort =
    window === 'day'
      ? ['TRENDING_DESC']
      : window === 'week'
        ? ['TRENDING_DESC', 'POPULARITY_DESC']
        : ['POPULARITY_DESC'];
  const status = window === 'week' ? 'RELEASING' : undefined;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: TRENDING_QUERY,
        variables: { type, country, perPage: 20, sort, status, startDateGreater },
      }),
      signal: controller.signal,
    });
    if (!res.ok) return [];
    const json = (await res.json()) as {
      data?: { Page?: { media?: AniListMediaNode[] } };
    };
    return (json.data?.Page?.media ?? []).map(normalizeAniListMedia);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

const RELATION_QUERY = `
query ($id: Int!) {
  Media(id: $id) {
    id
    type
    countryOfOrigin
    idMal title { english romaji native }
    startDate { year month day }
    status
    averageScore
    coverImage { large }
    bannerImage
    description(asHtml: false)
    genres
    episodes
    chapters
    siteUrl
    relations {
      edges {
        relationType
        node {
          id
          type
          countryOfOrigin
          isAdult
          idMal
          title { english romaji native }
          startDate { year month day }
          status
          averageScore
          coverImage { large }
          bannerImage
          description(asHtml: false)
          genres
          episodes
          chapters
          siteUrl
        }
      }
    }
  }
}
`;

const CURATED_ANILIST_IDS: Record<string, number> = {
  'frieren-anime': 154587,
  'solo-leveling-anime': 151807,
  'tower-of-god-anime': 115230,
  'laid-back-camp-anime': 98444,
  'mushishi-anime': 457,
  'apothecary-diaries-anime': 161645,
};

const RELATION_LABELS: Record<string, string> = {
  PREQUEL: 'Prequel',
  SEQUEL: 'Sequel',
  PARENT: 'Main Story',
  SIDE_STORY: 'Side Story',
  SPIN_OFF: 'Spin-off',
  ADAPTATION: 'Adaptation',
  SOURCE: 'Original Source',
};

const relationCache = new Map<number, { items: StoryItem[]; relations: StoryRelation[]; expiresAt: number }>();

export function extractAniListNumericId(storyId: string): number | null {
  if (CURATED_ANILIST_IDS[storyId]) return CURATED_ANILIST_IDS[storyId];
  const match = /^anilist-(?:anime|manga|manhwa)-(\d+)$/.exec(storyId);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function fetchAniListMediaWithRelations(
  aniId: number
): Promise<{ media: StoryItem | null; relatedItems: StoryItem[]; relations: StoryRelation[] }> {
  const cached = relationCache.get(aniId);
  if (cached && cached.expiresAt > Date.now()) {
    return { media: cached.items[0] ?? null, relatedItems: cached.items.slice(1), relations: cached.relations };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query: RELATION_QUERY, variables: { id: aniId } }),
      signal: controller.signal,
    });
    if (!res.ok) return { media: null, relatedItems: [], relations: [] };

    const json = (await res.json()) as {
      data?: {
        Media?: AniListMediaNode & {
          relations?: {
            edges?: {
              relationType?: string | null;
              node?: (AniListMediaNode & { isAdult?: boolean }) | null;
            }[];
          } | null;
        };
      };
    };

    const rawMedia = json.data?.Media;
    if (!rawMedia) return { media: null, relatedItems: [], relations: [] };

    const mainItem = normalizeAniListMedia(rawMedia);
    const allowedTypes = new Set([
      'PREQUEL',
      'SEQUEL',
      'PARENT',
      'SIDE_STORY',
      'SPIN_OFF',
      'ADAPTATION',
      'SOURCE',
    ]);
    const crossMediaTypes = new Set(['ADAPTATION', 'SOURCE']);
    const order: Record<string, number> = {
      PREQUEL: 0,
      SEQUEL: 1,
      PARENT: 2,
      SIDE_STORY: 3,
      SPIN_OFF: 4,
      ADAPTATION: 5,
      SOURCE: 6,
    };

    const relatedItems: StoryItem[] = [];
    const relations: StoryRelation[] = [];
    const seen = new Set<string>();

    for (const edge of rawMedia.relations?.edges ?? []) {
      const relType = edge.relationType ?? '';
      const node = edge.node;
      if (!node || node.isAdult || !allowedTypes.has(relType)) continue;
      const normalized = normalizeAniListMedia(node);
      if (seen.has(normalized.id)) continue;
      if (!crossMediaTypes.has(relType) && normalized.mediaType !== mainItem.mediaType) continue;
      seen.add(normalized.id);
      relatedItems.push(normalized);
      relations.push({
        id: normalized.id,
        title: normalized.title,
        relationType: relType as StoryRelation['relationType'],
        relationLabel: RELATION_LABELS[relType] ?? 'Related',
        mediaType: normalized.mediaType,
        year: normalized.year,
        coverImage: normalized.coverImage,
        totalUnits: normalized.totalUnits,
        unitLabel: normalized.unitLabel,
      });
    }

    relations.sort((a, b) => (order[a.relationType] ?? 9) - (order[b.relationType] ?? 9));
    relationCache.set(aniId, {
      items: [mainItem, ...relatedItems],
      relations,
      expiresAt: Date.now() + 15 * 60_000,
    });
    return { media: mainItem, relatedItems, relations };
  } catch {
    return { media: null, relatedItems: [], relations: [] };
  } finally {
    clearTimeout(timer);
  }
}


