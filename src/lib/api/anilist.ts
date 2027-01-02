import { fetchAniListCatalog } from './aniListCatalogFetch';
import type { MediaType, MoodTag, StoryItem, StoryRelation, StoryReleaseStatus } from '@/types/story';
import { sanitizeExternalUrl, sanitizeSynopsis } from '@/lib/utils/sanitize';
import { hasConflictingSeasons, seasonFromTitles } from '@/lib/media/animeSeasonMetadata';

const ANILIST_ENDPOINT = 'https://graphql.anilist.co';

const JAPANESE_ANIME_FORMATS = ['TV', 'TV_SHORT', 'MOVIE', 'OVA', 'ONA', 'SPECIAL'] as const;
const JAPANESE_ANIME_FORMAT_SET = new Set<string>(JAPANESE_ANIME_FORMATS);

export interface AniListMediaNode {
  synonyms?: string[] | null;
  id: number;
  idMal?: number | null;
  type: 'ANIME' | 'MANGA';
  format?: string | null;
  isAdult?: boolean | null;
  countryOfOrigin?: string | null;
  title?: {
    english?: string | null;
    romaji?: string | null;
    native?: string | null;
  } | null;
  startDate?: { year?: number | null; month?:number|null; day?:number|null } | null;
  status?: string | null;
  averageScore?: number | null;
  coverImage?: { extraLarge?: string | null; large?: string | null } | null;
  bannerImage?: string | null;
  description?: string | null;
  genres?: string[] | null;
  popularity?: number | null;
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
  const seasonTitles = [node.title?.english, node.title?.romaji, ...(node.synonyms ?? [])];

  return {
    animeFormat: isAnime ? node.format ?? null : null,
    animeSeasonNumber: isAnime ? seasonFromTitles(seasonTitles) : null,
    animeSeasonConflict: isAnime && hasConflictingSeasons(seasonTitles),
    sourceFormat: !isAnime ? node.format ?? null : null,
    id: `anilist-${mediaType}-${node.id}`,
    slug: `anilist-${mediaType}-${node.id}`,
    title,
    malId: node.idMal,
    alternativeTitles: [...new Set([node.title?.romaji, ...(node.synonyms ?? [])].filter((s): s is string => !!s))],
    nativeTitle: node.title?.native ?? null,
    mediaType,
    originalLanguage: node.countryOfOrigin ?? null,
    year: node.startDate?.year ?? null,
    releaseDate: node.startDate?.year && node.startDate.month && node.startDate.day ? [node.startDate.year,String(node.startDate.month).padStart(2,'0'),String(node.startDate.day).padStart(2,'0')].join('-') : null,
    status: mapStatus(node.status),
    rating: typeof node.averageScore === 'number' ? Number((node.averageScore / 10).toFixed(1)) : null,
    popularity: typeof node.popularity === 'number' ? node.popularity : null,
    coverImage:
      sanitizeExternalUrl(node.coverImage?.extraLarge) ??
      sanitizeExternalUrl(node.coverImage?.large) ??
      sanitizeExternalUrl(node.bannerImage),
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
query ($search: String, $type: MediaType, $country: CountryCode, $formatIn: [MediaFormat], $perPage: Int, $sort: [MediaSort]) {
  Page(page: 1, perPage: $perPage) {
    media(search: $search, type: $type, countryOfOrigin: $country, format_in: $formatIn, sort: $sort, isAdult: false) {
      id
      type
      countryOfOrigin
      idMal synonyms title { english romaji native }
      startDate { year month day }
      status
      averageScore
      coverImage { extraLarge large }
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
    mediaFilter === 'manhwa'
      ? 'KR'
      : mediaFilter === 'manga' || mediaFilter === 'anime'
        ? 'JP'
        : undefined;
  const formatIn = mediaFilter === 'anime' ? JAPANESE_ANIME_FORMATS : undefined;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const res = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: SEARCH_QUERY,
        variables: { search: query.trim() || undefined, type, country, formatIn, perPage: discover?18:10, sort: [discover?'TRENDING_DESC':'POPULARITY_DESC'] },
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
query ($type: MediaType, $country: CountryCode, $formatIn: [MediaFormat], $perPage: Int, $sort: [MediaSort], $status: MediaStatus, $startDateGreater: FuzzyDateInt) {
  Page(page: 1, perPage: $perPage) {
    media(type: $type, countryOfOrigin: $country, format_in: $formatIn, sort: $sort, status: $status, startDate_greater: $startDateGreater, isAdult: false) {
      id
      type
      countryOfOrigin
      idMal synonyms title { english romaji native }
      startDate { year month day }
      status
      averageScore
      coverImage { extraLarge large }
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
  mediaFilter?: MediaType | 'donghua'
): Promise<StoryItem[]> {
  if (mediaFilter === 'movie' || mediaFilter === 'tv') return [];

  const type = mediaFilter === 'anime' || mediaFilter === 'donghua' ? 'ANIME' : mediaFilter ? 'MANGA' : undefined;
  const country =
    mediaFilter === 'donghua'
      ? 'CN'
      : mediaFilter === 'manhwa'
        ? 'KR'
        : mediaFilter === 'manga' || mediaFilter === 'anime'
          ? 'JP'
          : undefined;
  const formatIn = mediaFilter === 'anime' || mediaFilter === 'donghua' ? JAPANESE_ANIME_FORMATS : undefined;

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
        variables: { type, country, formatIn, perPage: 20, sort, status, startDateGreater },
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

const DISCOVER_MEDIA_FIELDS = `
      id
      type
      format
      countryOfOrigin
      idMal
      synonyms
      title { english romaji native }
      startDate { year month day }
      status
      averageScore
      coverImage { extraLarge large }
      bannerImage
      description(asHtml: false)
      genres
      episodes
      chapters
      siteUrl
`;

const DISCOVER_PAGE_QUERY = `
query (
  $page: Int!,
  $perPage: Int!,
  $type: MediaType,
  $country: CountryCode,
  $formatIn: [MediaFormat],
  $status: MediaStatus,
  $statusNot: MediaStatus,
  $genre: String,
  $search: String,
  $startDateGreater: FuzzyDateInt,
  $startDateLesser: FuzzyDateInt,
  $averageScoreGreater: Int,
  $sort: [MediaSort]
) {
  Page(page: $page, perPage: $perPage) {
    pageInfo {
      hasNextPage
      total
    }
    media(
      type: $type,
      countryOfOrigin: $country,
      format_in: $formatIn,
      status: $status,
      status_not: $statusNot,
      genre: $genre,
      search: $search,
      startDate_greater: $startDateGreater,
      startDate_lesser: $startDateLesser,
      averageScore_greater: $averageScoreGreater,
      sort: $sort,
      isAdult: false
    ) {
${DISCOVER_MEDIA_FIELDS}
    }
  }
}
`;

type DiscoverVariables = {
  page: number;
  perPage: number;
  type: 'ANIME' | 'MANGA';
  country?: 'JP' | 'CN' | 'KR';
  formatIn?: readonly string[];
  status?: string;
  statusNot?: string;
  genre?: string;
  search?: string;
  startDateGreater?: number;
  startDateLesser?: number;
  averageScoreGreater?: number;
  sort: string[];
};

type DiscoverPageResult = {
  pageInfo?: { hasNextPage?: boolean; total?: number | null };
  media?: AniListMediaNode[];
};

interface QueuedDiscover {
  variables: DiscoverVariables;
  resolve: (page: DiscoverPageResult) => void;
  reject: (err: unknown) => void;
}

let discoverBatchQueue: QueuedDiscover[] = [];
let discoverBatchScheduled = false;

function flushDiscoverBatch() {
  discoverBatchScheduled = false;
  const batch = discoverBatchQueue;
  discoverBatchQueue = [];
  if (!batch.length) return;

  if (batch.length === 1) {
    const item = batch[0];
    void fetchAniListCatalog<{ errors?: unknown[]; data?: { Page?: DiscoverPageResult } }>(
      JSON.stringify({ query: DISCOVER_PAGE_QUERY, variables: item.variables })
    ).then(
      (json) => {
        if (json.errors?.length || !json.data?.Page) {
          item.reject(new Error('AniList catalog request failed'));
        } else {
          item.resolve(json.data.Page);
        }
      },
      (err) => item.reject(err)
    );
    return;
  }

  // Coalesce multiple same-tick discover calls (e.g. anime + manga + manhwa + donghua)
  // into a single aliased GraphQL POST to stay well within AniList's rate limit.
  const varDecls: string[] = [];
  const fields: string[] = [];
  const mergedVars: Record<string, unknown> = {};

  batch.forEach((entry, idx) => {
    const p = `q${idx}`;
    varDecls.push(
      `$${p}_page: Int!`,
      `$${p}_perPage: Int!`,
      `$${p}_type: MediaType`,
      `$${p}_country: CountryCode`,
      `$${p}_formatIn: [MediaFormat]`,
      `$${p}_status: MediaStatus`,
      `$${p}_statusNot: MediaStatus`,
      `$${p}_genre: String`,
      `$${p}_search: String`,
      `$${p}_startDateGreater: FuzzyDateInt`,
      `$${p}_startDateLesser: FuzzyDateInt`,
      `$${p}_averageScoreGreater: Int`,
      `$${p}_sort: [MediaSort]`
    );
    fields.push(`
  ${p}: Page(page: $${p}_page, perPage: $${p}_perPage) {
    pageInfo { hasNextPage total }
    media(
      type: $${p}_type,
      countryOfOrigin: $${p}_country,
      format_in: $${p}_formatIn,
      status: $${p}_status,
      status_not: $${p}_statusNot,
      genre: $${p}_genre,
      search: $${p}_search,
      startDate_greater: $${p}_startDateGreater,
      startDate_lesser: $${p}_startDateLesser,
      averageScore_greater: $${p}_averageScoreGreater,
      sort: $${p}_sort,
      isAdult: false
    ) { ...DiscoverMediaFields }
  }`);
    const v = entry.variables;
    mergedVars[`${p}_page`] = v.page;
    mergedVars[`${p}_perPage`] = v.perPage;
    mergedVars[`${p}_type`] = v.type;
    mergedVars[`${p}_country`] = v.country;
    mergedVars[`${p}_formatIn`] = v.formatIn;
    mergedVars[`${p}_status`] = v.status;
    mergedVars[`${p}_statusNot`] = v.statusNot;
    mergedVars[`${p}_genre`] = v.genre;
    mergedVars[`${p}_search`] = v.search;
    mergedVars[`${p}_startDateGreater`] = v.startDateGreater;
    mergedVars[`${p}_startDateLesser`] = v.startDateLesser;
    mergedVars[`${p}_averageScoreGreater`] = v.averageScoreGreater;
    mergedVars[`${p}_sort`] = v.sort;
  });

  const batchedQuery = `
fragment DiscoverMediaFields on Media {
${DISCOVER_MEDIA_FIELDS}
}
query (${varDecls.join(', ')}) {
${fields.join('\n')}
}`;

  void fetchAniListCatalog<{ errors?: unknown[]; data?: Record<string, DiscoverPageResult | undefined> }>(
    JSON.stringify({ query: batchedQuery, variables: mergedVars })
  ).then(
    (json) => {
      batch.forEach((entry, idx) => {
        const page = json.data?.[`q${idx}`];
        if (!page) {
          entry.reject(new Error('AniList catalog request failed'));
        } else {
          entry.resolve(page);
        }
      });
    },
    (err) => {
      batch.forEach((entry) => entry.reject(err));
    }
  );
}

function enqueueDiscoverPage(variables: DiscoverVariables): Promise<DiscoverPageResult> {
  return new Promise((resolve, reject) => {
    discoverBatchQueue.push({ variables, resolve, reject });
    if (!discoverBatchScheduled) {
      discoverBatchScheduled = true;
      queueMicrotask(flushDiscoverBatch);
    }
  });
}

const ANILIST_STATUS_MAP: Partial<Record<StoryItem['status'], string>> = {
  ongoing: 'RELEASING',
  completed: 'FINISHED',
  upcoming: 'NOT_YET_RELEASED',
  hiatus: 'HIATUS',
  cancelled: 'CANCELLED',
};

const AIRING_RECENT_QUERY = `
query ($page: Int!, $perPage: Int!, $airingAtLesser: Int!) {
  Page(page: $page, perPage: $perPage) {
    pageInfo {
      hasNextPage
    }
    airingSchedules(airingAt_lesser: $airingAtLesser, sort: TIME_DESC) {
      episode
      airingAt
      media {
        id
        type
        format
        isAdult
        countryOfOrigin
        idMal
        synonyms
        title { english romaji native }
        startDate { year month day }
        status
        averageScore
        coverImage { extraLarge large }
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
`;

async function discoverAniListRecentEpisodes(params: {
  page: number;
  perPage: number;
  status: StoryItem['status'] | 'all';
  q?: string;
}): Promise<{ items: StoryItem[]; hasNextPage: boolean; total: number | null }> {
  const { page, perPage, status, q } = params;
  const nowSec = Math.floor(Date.now() / 1000);

  {
    const json = await fetchAniListCatalog<{
      errors?: unknown[];
      data?: {
        Page?: {
          pageInfo?: { hasNextPage?: boolean };
          airingSchedules?: Array<{
            episode?: number | null;
            airingAt?: number | null;
            media?: AniListMediaNode | null;
          }>;
        };
      };
    }>(JSON.stringify({
        query: AIRING_RECENT_QUERY,
        variables: { page, perPage, airingAtLesser: nowSec },
      }));
    if (json.errors?.length || !json.data?.Page) throw new Error('AniList catalog request failed');
    const schedules = json.data.Page.airingSchedules ?? [];
    const seenIds = new Set<number>();
    const items: StoryItem[] = [];
    for (const sched of schedules) {
      const m = sched.media;
      if (!m || m.type !== 'ANIME' || m.isAdult || m.countryOfOrigin !== 'JP') continue;
      if (m.format && !JAPANESE_ANIME_FORMAT_SET.has(m.format)) continue;
      if (seenIds.has(m.id)) continue;
      const item = normalizeAniListMedia(m);
      if (status !== 'all' && item.status !== status) continue;
      if (item.status === 'upcoming') continue;
      if (!q?.trim() && !item.coverImage) continue;
      seenIds.add(m.id);
      if (typeof sched.episode === 'number' && sched.episode > 0) {
        item.latestChapter = `Ep. ${sched.episode}`;
      }
      items.push(item);
      if (items.length >= perPage) break;
    }
    return {
      items,
      hasNextPage: Boolean(json.data?.Page?.pageInfo?.hasNextPage),
      total: null,
    };
  }
}

/**
 * Fetches recently aired episodes from AniList airingSchedules filtered strictly
 * by countryOfOrigin ('JP' for Japanese Anime, 'CN' for Chinese Donghua).
 */
export async function fetchRecentAiringByOrigin(
  origin: 'JP' | 'CN',
  limit = 27
): Promise<{ items: StoryItem[]; candidatesFetched: number }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const seenIds = new Set<number>();
  const items: StoryItem[] = [];
  let candidatesFetched = 0;

  for (let page = 1; page <= 3 && items.length < limit; page += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(ANILIST_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          query: AIRING_RECENT_QUERY,
          variables: { page, perPage: 50, airingAtLesser: nowSec },
        }),
        signal: controller.signal,
      });
      if (!res.ok) break;
      const json = (await res.json()) as {
        data?: {
          Page?: {
            pageInfo?: { hasNextPage?: boolean };
            airingSchedules?: Array<{
              episode?: number | null;
              airingAt?: number | null;
              media?: AniListMediaNode | null;
            }>;
          };
        };
      };
      const schedules = json.data?.Page?.airingSchedules ?? [];
      candidatesFetched += schedules.length;

      for (const sched of schedules) {
        const m = sched.media;
        if (!m || m.type !== 'ANIME' || m.isAdult) continue;
        if (m.countryOfOrigin !== origin) continue;
        if (origin === 'JP' && m.format && !JAPANESE_ANIME_FORMATS.includes(m.format as typeof JAPANESE_ANIME_FORMATS[number])) {
          continue;
        }
        if (seenIds.has(m.id)) continue;
        const item = normalizeAniListMedia(m);
        if (item.status === 'upcoming' || !item.coverImage) continue;
        seenIds.add(m.id);
        if (typeof sched.episode === 'number' && sched.episode > 0) {
          item.latestChapter = `Episode ${sched.episode}`;
        }
        if (typeof sched.airingAt === 'number' && sched.airingAt > 0) {
          item.releaseDate = new Date(sched.airingAt * 1000).toISOString();
        }
        items.push(item);
        if (items.length >= limit) break;
      }

      if (!json.data?.Page?.pageInfo?.hasNextPage) break;
    } catch {
      break;
    } finally {
      clearTimeout(timer);
    }
  }

  return { items, candidatesFetched };
}

export async function discoverAniListPage(params: {
  page: number;
  perPage?: number;
  mediaType: 'anime' | 'manga' | 'manhwa';
  countryOfOrigin?: 'JP' | 'CN' | 'KR';
  status?: StoryItem['status'] | 'all';
  sort: string;
  genre?: string;
  year?: number;
  q?: string;
}): Promise<{ items: StoryItem[]; hasNextPage: boolean; total: number | null }> {
  const { page, perPage = 30, mediaType, countryOfOrigin, status = 'all', sort, genre, year, q } = params;

  if (
    mediaType === 'anime' &&
    countryOfOrigin !== 'CN' &&
    sort === 'recently_updated' &&
    !q?.trim() &&
    !genre?.trim() &&
    !year &&
    (status === 'all' || status === 'ongoing')
  ) {
    return discoverAniListRecentEpisodes({ page, perPage, status, q });
  }

  const type = mediaType === 'anime' ? 'ANIME' : 'MANGA';
  const country =
    countryOfOrigin ??
    (mediaType === 'manhwa' ? 'KR' : mediaType === 'manga' || mediaType === 'anime' ? 'JP' : undefined);
  const formatIn = mediaType === 'anime' && country !== 'CN' ? JAPANESE_ANIME_FORMATS : undefined;

  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  const todayInt = Number(
    `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}${String(
      now.getUTCDate()
    ).padStart(2, '0')}`
  );

  let startDateGreater: number | undefined;
  let startDateLesser: number | undefined;
  if (year && Number.isFinite(year)) {
    startDateGreater = year * 10000;
    startDateLesser = (year + 1) * 10000;
  }

  let aniStatus = status !== 'all' ? ANILIST_STATUS_MAP[status] : undefined;
  let statusNot: string | undefined;
  if (status !== 'upcoming') {
    statusNot = 'NOT_YET_RELEASED';
    if (startDateLesser && startDateLesser > todayInt + 1) {
      startDateLesser = todayInt + 1;
    }
  }

  const aniSort = (() => {
    switch (sort) {
      case 'newest':
        return ['START_DATE_DESC', 'POPULARITY_DESC'];
      case 'recently_updated':
        if (!aniStatus) aniStatus = 'RELEASING';
        return ['START_DATE_DESC', 'TRENDING_DESC'];
      case 'popular_day':
      case 'popular_week':
        return ['TRENDING_DESC', 'POPULARITY_DESC'];
      case 'rating':
        return ['SCORE_DESC', 'POPULARITY_DESC'];
      case 'title':
        return ['TITLE_ENGLISH'];
      case 'popular_month':
      case 'recommended':
      default:
        return ['POPULARITY_DESC'];
    }
  })();


  {
    const pageData = await enqueueDiscoverPage({
      page,
      perPage,
      type,
      country,
      formatIn,
      status: aniStatus,
      statusNot,
      genre: genre?.trim() || undefined,
      search: q?.trim() || undefined,
      startDateGreater,
      startDateLesser,
      averageScoreGreater: sort === 'rating' ? 1 : undefined,
      sort: aniSort,
    });
    const rawItems = (pageData?.media ?? []).map(normalizeAniListMedia);
    const items = rawItems.filter((item) => {
      if (status !== 'all' && item.status !== status) return false;
      if (status !== 'upcoming') {
        if (item.status === 'upcoming') return false;
        if (item.releaseDate && item.releaseDate > todayStr) return false;
      }
      if (!q?.trim() && !item.coverImage) return false;
      return true;
    });
    return {
      items,
      hasNextPage: Boolean(pageData?.pageInfo?.hasNextPage),
      total: typeof pageData?.pageInfo?.total === 'number' ? pageData.pageInfo.total : null,
    };
  }
}

const RELATION_QUERY = `
query ($id: Int!) {
  Media(id: $id) {
    id
    type
    format
    countryOfOrigin
    idMal synonyms title { english romaji native }
    startDate { year month day }
    status
    averageScore
    coverImage { extraLarge large }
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
          format
          countryOfOrigin
          isAdult
          idMal
          synonyms
          title { english romaji native }
          startDate { year month day }
          status
          averageScore
          coverImage { extraLarge large }
          bannerImage
          description(asHtml: false)
          genres
          episodes
          chapters
          siteUrl
        }
      }
    }
    recommendations(sort: RATING_DESC, perPage: 16) {
      nodes {
        rating
        mediaRecommendation {
          id
          type
          format
          countryOfOrigin
          isAdult
          idMal
          synonyms
          title { english romaji native }
          startDate { year month day }
          status
          averageScore
          coverImage { extraLarge large }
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

type RelationResult = {
  media: StoryItem | null;
  relatedItems: StoryItem[];
  relations: StoryRelation[];
  recommendations?: StoryItem[];
};

const relationCache = new Map<
  number,
  { items: StoryItem[]; relations: StoryRelation[]; recommendations: StoryItem[]; expiresAt: number }
>();
const relationInFlight = new Map<number, Promise<RelationResult>>();

export function extractAniListNumericId(storyId: string): number | null {
  if (CURATED_ANILIST_IDS[storyId]) return CURATED_ANILIST_IDS[storyId];
  const match = /^anilist-(?:anime|manga|manhwa)-(\d+)$/.exec(storyId);
  if (!match) return null;
  const parsed = Number(match[1]);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function fetchAniListMediaWithRelations(
  aniId: number
): Promise<RelationResult> {
  const cached = relationCache.get(aniId);
  if (cached && cached.expiresAt > Date.now()) {
    return {
      media: cached.items[0] ?? null,
      relatedItems: cached.items.slice(1),
      relations: cached.relations,
      recommendations: cached.recommendations,
    };
  }

  const inflight = relationInFlight.get(aniId);
  if (inflight) return inflight;

  const task: Promise<RelationResult> = (async () => {
    const staleFallback: RelationResult = cached
      ? {
          media: cached.items[0] ?? null,
          relatedItems: cached.items.slice(1),
          relations: cached.relations,
          recommendations: cached.recommendations,
        }
      : { media: null, relatedItems: [], relations: [], recommendations: [] };

    const body = JSON.stringify({ query: RELATION_QUERY, variables: { id: aniId } });
    let json:
      | {
          data?: {
            Media?: AniListMediaNode & {
              relations?: {
                edges?: {
                  relationType?: string | null;
                  node?: (AniListMediaNode & { isAdult?: boolean }) | null;
                }[];
              } | null;
              recommendations?: {
                nodes?: {
                  rating?: number | null;
                  mediaRecommendation?: (AniListMediaNode & { isAdult?: boolean }) | null;
                }[];
              } | null;
            };
          };
        }
      | null = null;

    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(ANILIST_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body,
          signal: controller.signal,
        });
        if (res.ok) {
          json = await res.json();
          break;
        }
        const retryable = res.status === 429 || (res.status >= 500 && res.status <= 504);
        if (!retryable || attempt >= 1) return staleFallback;
        const retryAfter = Number(res.headers.get('retry-after'));
        const delayMs =
          Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(2500, retryAfter * 1000)
            : 700;
        clearTimeout(timer);
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      } catch {
        if (attempt >= 1) return staleFallback;
        await new Promise((r) => setTimeout(r, 500));
      } finally {
        clearTimeout(timer);
      }
    }

    const rawMedia = json?.data?.Media;
    if (!rawMedia) return staleFallback;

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
        animeFormat: normalized.animeFormat,
        animeSeasonNumber: normalized.animeSeasonNumber,
        animeSeasonConflict: normalized.animeSeasonConflict,
        sourceFormat: normalized.sourceFormat,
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

    const recommendations: StoryItem[] = [];
    const seenRecs = new Set<string>([mainItem.id, ...seen]);
    for (const recNode of rawMedia.recommendations?.nodes ?? []) {
      if (typeof recNode.rating === 'number' && recNode.rating < 0) continue;
      const media = recNode.mediaRecommendation;
      if (!media || media.isAdult) continue;
      const normalized = normalizeAniListMedia(media);
      if (!normalized.coverImage || seenRecs.has(normalized.id)) continue;
      seenRecs.add(normalized.id);
      recommendations.push(normalized);
    }

    relations.sort((a, b) => (order[a.relationType] ?? 9) - (order[b.relationType] ?? 9));
    relationCache.set(aniId, {
      items: [mainItem, ...relatedItems],
      relations,
      recommendations,
      expiresAt: Date.now() + 60 * 60_000,
    });
    return { media: mainItem, relatedItems, relations, recommendations };
  })().finally(() => {
    relationInFlight.delete(aniId);
  });

  relationInFlight.set(aniId, task);
  return task;
}


