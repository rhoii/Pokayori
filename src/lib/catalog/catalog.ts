import { CURATED_BRIDGES, CURATED_STORIES } from '@/data/curatedCatalog';
import { AniListCatalogError } from '@/lib/api/aniListCatalogFetch';
import { getEnrichedCuratedStories, fetchAniListArt } from '@/lib/catalog/coverEnricher';
import { isDiscoveryEligible } from '@/lib/catalog/availability';
import {
  baseTitleKey,
  dedupeCrossProviderStories,
  matchesDisplayCategory,
  type DisplayMediaCategory,
} from '@/lib/catalog/classification';

/**
 * Spaces out separate adaptations of the same franchise/title in default
 * recommended feeds so Frieren anime/manga or Solo Leveling anime/manhwa
 * do not appear back-to-back, without dropping any adaptation.
 */
export function diversifyAdaptations(items: StoryItem[], minGap = 5): StoryItem[] {
  if (items.length <= 2) return items;
  const result: StoryItem[] = [];
  const deferred: StoryItem[] = [];

  const getKey = (item: StoryItem) => baseTitleKey(item.title) || item.franchiseId || item.id;
  const hasKeyInRange = (arr: StoryItem[], key: string, start: number, end: number) => {
    for (let i = Math.max(0, start); i < Math.min(arr.length, end); i++) {
      if (getKey(arr[i]) === key) return true;
    }
    return false;
  };

  for (const item of items) {
    const key = getKey(item);
    if (!hasKeyInRange(result, key, result.length - minGap, result.length)) {
      result.push(item);
    } else {
      deferred.push(item);
    }
  }

  for (const item of deferred) {
    const key = getKey(item);
    let inserted = false;
    for (let pos = result.length; pos >= 1; pos--) {
      if (!hasKeyInRange(result, key, pos - minGap, pos + minGap)) {
        result.splice(pos, 0, item);
        inserted = true;
        break;
      }
    }
    if (!inserted) {
      for (let pos = result.length; pos >= 2; pos--) {
        if (!hasKeyInRange(result, key, pos - 1, pos + 1)) {
          result.splice(pos, 0, item);
          inserted = true;
          break;
        }
      }
    }
    if (!inserted) result.push(item);
  }
  return result;
}
import { getPokayoriDb } from '@/lib/db/sqlite';
import { dedupeInFlight } from '@/lib/media/providerHealth';
import { discoverAniListPage, searchAniList, fetchAniListTrending, extractAniListNumericId } from '@/lib/api/anilist';
import { catalogSearch } from './search';
import { discoverTmdbPage, fetchTmdbStoryById, fetchTmdbTrending, extractTmdbId, searchTmdbMovies, searchTmdbTv } from '@/lib/api/tmdb';
import type { MediaType, MoodTag, StoryDetailPayload, StoryItem, StoryReleaseStatus } from '@/types/story';

export type CatalogSort =
  | 'recommended'
  | 'popular_day'
  | 'popular_week'
  | 'popular_month'
  | 'rating'
  | 'newest'
  | 'recently_updated'
  | 'title';

export interface CatalogQueryOptions {
  q?: string;
  tab?: 'all' | 'watch' | 'read';
  media?: DisplayMediaCategory | 'all';
  mood?: MoodTag | 'all';
  genre?: string;
  year?: number;
  sort?: CatalogSort;
  status?: StoryReleaseStatus|'all';
  includeLive?: boolean;
}

export interface CatalogPageResult {
  items: StoryItem[];
  total: number | null;
  hasMore: boolean;
  page: number;
  partial?: boolean;
  stale?: boolean;
}

// TMDB returns fixed-size pages. Slice them into the same-sized batches used
// by the other sources so mixed discovery stays balanced across scroll pages.
async function discoverTmdbBatch(
  mediaType: 'movie' | 'tv',
  page: number,
  size: number,
  filters: { status: StoryReleaseStatus | 'all'; sort: CatalogSort; genre?: string; year?: number; q?: string }
) {
  const upstreamSize = 20;
  const start = (page - 1) * size;
  const upstreamPage = Math.floor(start / upstreamSize) + 1;
  const offset = start % upstreamSize;
  const first = await discoverTmdbPage({ ...filters, mediaType, page: upstreamPage });
  let items = first.items.slice(offset, offset + size);
  let hasNextPage = first.items.length > offset + size || first.hasNextPage;
  if (offset + size > upstreamSize && first.hasNextPage) {
    const next = await discoverTmdbPage({ ...filters, mediaType, page: upstreamPage + 1 });
    const remaining = offset + size - upstreamSize;
    items = [...items, ...next.items.slice(0, remaining)];
    hasNextPage = next.items.length > remaining || next.hasNextPage;
  }
  return { items, hasNextPage, total: null };
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const g = globalThis as typeof globalThis & {
  __pokayoriSearchCache?: Map<string, CacheEntry<StoryItem[]>>;
  __pokayoriDynamicStoryIndex?: Map<string, StoryItem>;
  __pokayoriDiscoveryCache?: CacheEntry<StoryItem[]>;
  __pokayoriDiscoveryPending?: Promise<StoryItem[]>;
};
const searchCache = (g.__pokayoriSearchCache ??= new Map<string, CacheEntry<StoryItem[]>>());
const dynamicStoryIndex = (g.__pokayoriDynamicStoryIndex ??= new Map<string, StoryItem>());

type Release = Pick<StoryItem, 'status' | 'totalUnits'>;
const releases = new Map<string, CacheEntry<Release | null>>();

function rememberRelease(item: StoryItem, release: Release | null) {
  const value = release && release.status !== 'unknown'
    ? { status: release.status, totalUnits: release.totalUnits } : null;
  releases.set(item.id, { value, expiresAt: Date.now() + (value ? 30 * 60_000 : 60_000) });
  if (!value || (item.status === value.status && item.totalUnits === value.totalUnits)) return;
  const updated = { ...item, ...value };
  dynamicStoryIndex.set(item.id, updated);
  if (!process.env.VITEST) {
    try { getPokayoriDb().upsertMediaItem(updated); } catch { /* Use the in-memory copy. */ }
  }
}

async function refreshReleases(items: StoryItem[]) {
  const stale = (item: StoryItem) => (releases.get(item.id)?.expiresAt ?? 0) <= Date.now();
  const series = items.filter(item => item.mediaType === 'tv' && extractTmdbId(item.id) && stale(item));
  const printAndAnime = items.filter(item => item.id.startsWith('anilist-') && extractAniListNumericId(item.id) && stale(item));
  async function refreshAniList() {
    while (printAndAnime.length) {
      const batch = printAndAnime.splice(0, 50);
      const ids = batch.map(item => extractAniListNumericId(item.id)!);
      const patches = await dedupeInFlight('releases:' + ids.join(','), () => fetchAniListArt(ids));
      batch.forEach((item, i) => {
        const release = patches.get(ids[i])?.release;
        rememberRelease(item, release?.unitLabel === item.unitLabel ? release : null);
      });
      if (!patches.size) break;
    }
  }
  async function refreshTv() {
    while (series.length) {
      const item = series.shift()!;
      if (!stale(item)) continue;
      const id = extractTmdbId(item.id)!.numericId;
      const full = await dedupeInFlight('tv-details:' + id, () => fetchTmdbStoryById('tv', id));
      rememberRelease(item, full?.id === item.id ? full : null);
    }
  }
  await Promise.all([refreshAniList(), ...Array.from({ length: Math.min(5, series.length) }, refreshTv)]);
}

function refreshDiscovery(): Promise<StoryItem[]> {
  if (g.__pokayoriDiscoveryPending) return g.__pokayoriDiscoveryPending;
  g.__pokayoriDiscoveryPending = Promise.all([
    searchAniList('', 'anime', true),
    searchAniList('', 'manga', true),
    searchAniList('', 'manhwa', true),
    searchTmdbMovies('', true),
    searchTmdbTv('', true),
  ])
    .then((groups) => {
      const items = dedupeStories(groups.flat());
      const known = new Set(CURATED_STORIES.map((item) => item.mediaType + ':' + item.title.toLowerCase().trim()));
      const seenIds = new Set<string>(CURATED_STORIES.map((item) => item.id));
      const result: StoryItem[] = [];
      for (const item of items) {
        if (known.has(item.mediaType + ':' + item.title.toLowerCase().trim())) continue;
        if (item.source === 'anilist') rememberRelease(item, item);
        let saved = item;
        try {
          if (!process.env.VITEST) {
            const db = getPokayoriDb();
            const entry = db.upsertMediaItem(item);
            if (entry.id !== item.id) saved = { ...item, id: entry.id, slug: entry.id };
          }
        } catch {
          /* Keep the title usable in this process if persistence is unavailable. */
        }
        if (seenIds.has(saved.id)) continue;
        seenIds.add(saved.id);
        dynamicStoryIndex.set(saved.id, saved);
        result.push(saved);
      }
      g.__pokayoriDiscoveryCache = {
        value: result,
        expiresAt: Date.now() + (result.length ? 15 * 60_000 : 60_000),
      };
      return result;
    })
    .finally(() => {
      g.__pokayoriDiscoveryPending = undefined;
    });
  return g.__pokayoriDiscoveryPending;
}

async function getDiscovery(): Promise<StoryItem[]> {
  const cached = g.__pokayoriDiscoveryCache;
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached && cached.value.length > 0) {
    // Serve stale discovery immediately and refresh in background so Home loads instantly
    void refreshDiscovery();
    return cached.value;
  }
  return refreshDiscovery();
}

export function registerDynamicStories(items: StoryItem[]) {
  for (const item of items) {
    dynamicStoryIndex.set(item.id, item);
  }
}

export function clearCatalogCache() {
  releases.clear();
  searchCache.clear();
  pageCache.clear();
  dynamicStoryIndex.clear();
  g.__pokayoriDiscoveryCache = undefined;
}

function dedupeStories(items: StoryItem[]): StoryItem[] {
  const seen = new Set<string>();
  const result: StoryItem[] = [];
  for (const item of items) {
    // Keep remakes/adaptations from different years (e.g. How to Train Your Dragon 2010 vs 2025)
    const key = `${item.mediaType}:${item.title.toLowerCase().trim()}:${item.year ?? ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

function trendingWindowFromSort(sort: CatalogSort): 'day' | 'week' | 'month' | null {
  if (sort === 'popular_day') return 'day';
  if (sort === 'popular_week') return 'week';
  if (sort === 'popular_month') return 'month';
  return null;
}

function sortStories(
  items: StoryItem[],
  sort: CatalogSort,
  trendingRank?: Map<string, number>
): StoryItem[] {
  const copy = [...items];
  switch (sort) {
    case 'popular_day':
    case 'popular_week':
    case 'popular_month':
      return copy.sort((a, b) => {
        const ra = trendingRank?.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const rb = trendingRank?.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        if (ra !== rb) return ra - rb;
        return (b.rating ?? 0) - (a.rating ?? 0) || (b.year ?? 0) - (a.year ?? 0);
      });
    case 'rating':
      return copy.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    case 'newest':
    case 'recently_updated':
      return copy.sort((a, b) => {
        const da = a.releaseDate ?? (a.year ? `${a.year}-01-01` : '');
        const db = b.releaseDate ?? (b.year ? `${b.year}-01-01` : '');
        if (da !== db) return db.localeCompare(da);
        return (b.year ?? 0) - (a.year ?? 0);
      });
    case 'title':
      return copy.sort((a, b) => a.title.localeCompare(b.title));
    case 'recommended':
    default:
      return copy;
  }
}

function readScrapedItemsSafe(): StoryItem[] {
  if (process.env.VITEST) return [];
  try {
    return getPokayoriDb().listItems();
  } catch {
    return [];
  }
}

export async function queryCatalog(options: CatalogQueryOptions = {}): Promise<StoryItem[]> {
  const {
    q = '',
    media = 'all',
    mood = 'all',
    sort = 'recommended',
    status = 'all',
    includeLive = true,
  } = options;

  const trimmedQuery = q.trim().toLowerCase();
  const cacheKey = JSON.stringify(['ranked-v5', trimmedQuery, media, mood, sort, status, includeLive]);
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  return dedupeInFlight(`catalog:${cacheKey}`, async () => {
  const curatedBase = await getEnrichedCuratedStories();
  const scrapedBase = readScrapedItemsSafe().map(item => {
    // Legacy TV search rows used "completed" as a placeholder.
    if (item.source === 'tmdb' && item.mediaType === 'tv' && !item.totalUnits && item.status === 'completed') {
      return { ...item, status: 'unknown' as const };
    }
    return item;
  });
  let pool: StoryItem[] = dedupeStories([...curatedBase, ...scrapedBase]);

  const search = catalogSearch(trimmedQuery, pool);
  const trendingWindow = trendingWindowFromSort(sort);
  const trendingRank = new Map<string, number>();

  if (includeLive && !trimmedQuery) {
    if (trendingWindow) {
      const groups = await Promise.all([
        media === 'all' || media === 'anime' ? fetchAniListTrending(trendingWindow, 'anime') : [],
        media === 'all' || media === 'manga' ? fetchAniListTrending(trendingWindow, 'manga') : [],
        media === 'all' || media === 'manhwa' ? fetchAniListTrending(trendingWindow, 'manhwa') : [],
        media === 'all' || media === 'movie' ? fetchTmdbTrending('movie', trendingWindow) : [],
        media === 'all' || media === 'tv' ? fetchTmdbTrending('tv', trendingWindow) : [],
      ]);
      // Interleave groups round-robin so 'All Stories' shows a balanced mix across formats
      const interleaved: StoryItem[] = [];
      const maxLen = Math.max(0, ...groups.map((g) => g.length));
      for (let i = 0; i < maxLen; i++) {
        for (const group of groups) {
          if (group[i]) interleaved.push(group[i]);
        }
      }
      interleaved.forEach((item, idx) => {
        if (!trendingRank.has(item.id)) trendingRank.set(item.id, idx);
        if (item.source === 'anilist') rememberRelease(item, item);
        dynamicStoryIndex.set(item.id, item);
        if (!process.env.VITEST) {
          try {
            getPokayoriDb().upsertMediaItem(item);
          } catch {
            // Non-fatal
          }
        }
      });
      const discovered = await getDiscovery();
      pool = dedupeStories([...interleaved, ...curatedBase, ...discovered, ...scrapedBase]);
    } else {
      const discovered = await getDiscovery();
      pool = dedupeStories([...curatedBase, ...discovered, ...scrapedBase]);
    }
  }

  // Fetch live results when user enters a search query
  if (includeLive && trimmedQuery.length >= 2) {
    const mediaFilter: MediaType | undefined =
      media === 'all' ? undefined : media === 'donghua' ? 'anime' : media;
    const lookup = async (term: string) => {
      const groups = await Promise.all([
        media === 'movie' || media === 'tv' ? [] : searchAniList(term, mediaFilter),
        media === 'all' || media === 'movie' ? searchTmdbMovies(term) : [],
        media === 'all' || media === 'tv' ? searchTmdbTv(term) : [],
      ]);
      return groups.flat();
    };
    const live = await lookup(search.providerQuery || trimmedQuery);
    // Either word could contain the typo. Bound fallback lookups and retain only close matches.
    const strong = (item: StoryItem) => matchesDisplayCategory(item, media) && search.score(item) >= 50;
    if (!live.some(strong) && !pool.some(strong)) {
      const anchors = [...new Set(search.providerQuery.split(' '))]
        .filter(word => word.length >= 4 && word !== search.providerQuery)
        .sort((a, b) => b.length - a.length).slice(0, 2);
      if (!anchors.length && /^[a-z]{6,}$/.test(search.providerQuery)) {
        anchors.push(search.providerQuery.slice(0, 4));
      }
      const fallback = await Promise.all(anchors.map(lookup));
      live.push(...fallback.flat().filter(strong));
    }
    for (const item of live) {
      if (item.source === 'anilist') rememberRelease(item, item);
      dynamicStoryIndex.set(item.id, item);
      if (!process.env.VITEST) {
        try {
          getPokayoriDb().upsertMediaItem(item);
        } catch {
          // Non-fatal if DB persistence is unavailable
        }
      }
    }
    pool = dedupeStories([...curatedBase, ...live, ...scrapedBase]);
  }

  const ranked = pool
    .filter(item => matchesDisplayCategory(item, media) &&
      (mood === 'all' || item.moods.includes(mood)))
    .map(item => ({ item, score: trimmedQuery ? search.score(item) : 1 }))
    .filter(row => row.score > 0)
    .sort((a,b) => b.score - a.score);

  if (includeLive) {
    // Use the provider's full record before filtering. Let large cold caches finish
    // in the background so an unavailable upstream can't stall browsing.
    const refresh = refreshReleases(ranked.map(row => row.item));
    let timer: ReturnType<typeof setTimeout> | undefined;
    const completed = await Promise.race([
      refresh.then(() => true),
      new Promise<false>(resolve => { timer = setTimeout(() => resolve(false), status === 'all' ? 2000 : 6000); }),
    ]);
    clearTimeout(timer);
    if (!completed) void refresh.then(() => searchCache.delete(cacheKey));
    for (const row of ranked) {
      const release = releases.get(row.item.id)?.value;
      if (release) row.item = { ...row.item, ...release };
      else if (row.item.mediaType === 'tv' && row.item.status === 'unknown') {
        const saved = scrapedBase.find(item => item.id === row.item.id);
        if (saved?.totalUnits) row.item = saved;
      }
    }
  }
  const filtered = ranked.map(row => row.item).filter(item => status === 'all' || item.status === status);
  const sortedRaw = sortStories(filtered, sort, trendingRank);
  const sorted = sort === 'recommended' && !trimmedQuery ? diversifyAdaptations(sortedRaw) : sortedRaw;
  // Keep searchCache bounded (max 150 entries)
  if (searchCache.size >= 150) {
    const now = Date.now();
    for (const [k, v] of searchCache) {
      if (v.expiresAt <= now) searchCache.delete(k);
    }
    if (searchCache.size >= 150) {
      const oldestKey = searchCache.keys().next().value;
      if (oldestKey !== undefined) searchCache.delete(oldestKey);
    }
  }
  // A transient provider failure must not hide a match for five minutes.
  if (sorted.length || !trimmedQuery) {
    searchCache.set(cacheKey, { value: sorted, expiresAt: Date.now() + CACHE_TTL_MS });
  }
  return sorted;
  });
}

const pageCache = new Map<string, CacheEntry<CatalogPageResult>>();

export async function queryCatalogPage(
  options: CatalogQueryOptions & { page?: number; perPage?: number } = {}
): Promise<CatalogPageResult> {
  const {
    q = '',
    tab = 'all',
    media = 'all',
    mood = 'all',
    genre = '',
    year,
    sort = 'recommended',
    status = 'all',
    page = 1,
    perPage = 30,
  } = options;

  const safePage = Math.max(1, Math.floor(page));
  const safePerPage = Math.min(50, Math.max(10, Math.floor(perPage)));
  const trimmedQ = q.trim();
  const trimmedGenre = genre.trim();
  const cacheKey = JSON.stringify([
    'page-v3',
    trimmedQ.toLowerCase(),
    tab,
    media,
    mood,
    trimmedGenre.toLowerCase(),
    year ?? null,
    sort,
    status,
    safePage,
    safePerPage,
  ]);

  const cached = pageCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  return dedupeInFlight(`catalog-page:${cacheKey}`, async () => {
    // AniList already supplies artwork for these pages. Avoid waiting for the
    // unrelated cross-provider artwork enrichment on a cold serverless start.
    const curatedBase = ['anime', 'donghua', 'manga', 'manhwa'].includes(media)
      ? CURATED_STORIES : await getEnrichedCuratedStories();

    let combined: StoryItem[] = [];
    let hasMore = false;
    let total: number | null = null;
    let partial = false;

    if (media === 'anime' || media === 'donghua' || media === 'manga' || media === 'manhwa') {
      const res = await discoverAniListPage({
        page: safePage,
        perPage: safePerPage,
        mediaType: media === 'donghua' ? 'anime' : media,
        countryOfOrigin: media === 'donghua' ? 'CN' : undefined,
        status,
        sort,
        genre: trimmedGenre || undefined,
        year,
        q: trimmedQ || undefined,
      });
      combined = res.items;
      hasMore = res.hasNextPage;
      total = res.total;
    } else if (media === 'movie' || media === 'tv') {
      const res = await discoverTmdbPage({
        page: safePage,
        mediaType: media,
        status,
        sort,
        genre: trimmedGenre || undefined,
        year,
        q: trimmedQ || undefined,
      });
      combined = res.items;
      hasMore = res.hasNextPage;
      total = res.total;
    } else {
      // 'all': query only the media types matching the active tab (Watch / Read / All)
      const targetTypes: MediaType[] =
        tab === 'watch'
          ? ['anime', 'tv', 'movie']
          : tab === 'read'
            ? ['manga', 'manhwa']
            : ['anime', 'movie', 'manga', 'tv', 'manhwa'];
      const perSource = Math.max(1, Math.ceil(safePerPage / (targetTypes.length + (targetTypes.includes('anime') ? 1 : 0))));

      const empty = Promise.resolve({ items: [] as StoryItem[], hasNextPage: false, total: 0 as number | null });
      const responses = await Promise.allSettled([
        targetTypes.includes('anime')
          ? discoverAniListPage({
              page: safePage,
              perPage: perSource,
              mediaType: 'anime',
              status,
              sort,
              genre: trimmedGenre || undefined,
              year,
              q: trimmedQ || undefined,
            })
          : empty,
        targetTypes.includes('manga')
          ? discoverAniListPage({
              page: safePage,
              perPage: perSource,
              mediaType: 'manga',
              status,
              sort,
              genre: trimmedGenre || undefined,
              year,
              q: trimmedQ || undefined,
            })
          : empty,
        targetTypes.includes('manhwa')
          ? discoverAniListPage({
              page: safePage,
              perPage: perSource,
              mediaType: 'manhwa',
              status,
              sort,
              genre: trimmedGenre || undefined,
              year,
              q: trimmedQ || undefined,
            })
          : empty,
        targetTypes.includes('movie')
          ? discoverTmdbBatch('movie', safePage, perSource, {
              status,
              sort,
              genre: trimmedGenre || undefined,
              year,
              q: trimmedQ || undefined,
            })
          : empty,
        targetTypes.includes('tv')
          ? discoverTmdbBatch('tv', safePage, perSource, {
              status,
              sort,
              genre: trimmedGenre || undefined,
              year,
              q: trimmedQ || undefined,
            })
          : empty,
        targetTypes.includes('anime')
          ? discoverAniListPage({
              page: safePage, perPage: perSource, mediaType: 'anime', countryOfOrigin: 'CN',
              status, sort, genre: trimmedGenre || undefined, year, q: trimmedQ || undefined,
            })
          : empty,
      ]);

      const failures = responses.filter((response) => response.status === 'rejected').length;
      if (failures === targetTypes.length + (targetTypes.includes('anime') ? 1 : 0)) {
        throw new Error('Catalog sources unavailable');
      }
      partial = failures > 0;
      const [animeRes, mangaRes, manhwaRes, movieRes, tvRes, donghuaRes] =
        responses.map((response) => response.status === 'fulfilled' ? response.value : { items: [], hasNextPage: false, total: null });
      const groups = [animeRes.items, movieRes.items, tvRes.items, donghuaRes.items, mangaRes.items, manhwaRes.items];
      const maxLen = Math.max(0, ...groups.map((g) => g.length));
      for (let i = 0; i < maxLen; i++) {
        for (const g of groups) {
          if (g[i]) combined.push(g[i]);
        }
      }
      hasMore = [animeRes, mangaRes, manhwaRes, movieRes, tvRes, donghuaRes].some((r) => r.hasNextPage);
      // Multi-provider merged totals can include cross-provider post-filtering; show truthful loaded count
      total = null;
    }

    // On page 1 with active filters or fallback, merge matching curated titles if live results are sparse
    if (safePage === 1 && combined.length < safePerPage) {
      const search = catalogSearch(trimmedQ.toLowerCase(), curatedBase);
      const curatedMatches = curatedBase.filter((item) => {
        if (!matchesDisplayCategory(item, media)) return false;
        if (tab === 'watch' && (item.mediaType === 'manga' || item.mediaType === 'manhwa')) return false;
        if (tab === 'read' && item.mediaType !== 'manga' && item.mediaType !== 'manhwa') return false;
        if (status !== 'all' && item.status !== status) return false;
        if (status !== 'upcoming' && item.status === 'upcoming') return false;
        if (!trimmedQ && !item.coverImage) return false;
        if (year && item.year !== year) return false;
        if (
          trimmedGenre &&
          !item.genres.some((g) => g.toLowerCase() === trimmedGenre.toLowerCase())
        ) {
          return false;
        }
        if (trimmedQ && search.score(item) <= 0) return false;
        return true;
      });
      combined = dedupeStories([...combined, ...curatedMatches]);
    }

    // Apply mood filter + availability/classification rules when browsing (keep direct search & explicit Upcoming accessible)
    const moodFiltered = (
      mood === 'all' ? combined : combined.filter((item) => item.moods.includes(mood))
    ).filter((item) => {
      if (media !== 'all' && !matchesDisplayCategory(item, media)) return false;
      // Format catalogs browse metadata independently of playback verification.
      // Unrated animation can still be a valid catalog entry.
      const animationCatalog = item.mediaType === 'anime' && (media === 'all' || media === 'anime' || media === 'donghua');
      if (!trimmedQ && status !== 'upcoming' &&
        (animationCatalog ? item.status === 'upcoming' || !item.coverImage : !isDiscoveryEligible(item))) return false;
      return true;
    });

    const seenIds = new Set<string>();
    const deduped = media === 'all' || media === 'anime' || media === 'donghua'
      ? moodFiltered.filter((item) => {
          if (seenIds.has(item.id)) return false;
          seenIds.add(item.id);
          return true;
        })
      : dedupeCrossProviderStories(dedupeStories(moodFiltered));
    const isRecommendedLike =
      sort === 'recommended' || sort === 'popular_day' || sort === 'popular_week' || sort === 'popular_month';
    const sorted = isRecommendedLike ? deduped : sortStories(deduped, sort);
    const finalItems = sort === 'recommended' && !trimmedQ ? diversifyAdaptations(sorted) : sorted;

    for (const item of finalItems) {
      dynamicStoryIndex.set(item.id, item);
      if (item.source === 'anilist') rememberRelease(item, item);
      if (!process.env.VITEST) {
        try {
          getPokayoriDb().upsertMediaItem(item);
        } catch {
          // Non-fatal on serverless filesystems
        }
      }
    }

    const result: CatalogPageResult = {
      items: finalItems,
      total: mood === 'all' && deduped.length === combined.length &&
        (!hasMore || media === 'movie' || media === 'tv') ? total : null,
      hasMore,
      page: safePage,
      ...(partial ? { partial: true } : {}),
    };

    if (partial) return result;
    if (pageCache.size >= 150) {
      const oldest = pageCache.keys().next().value;
      if (oldest !== undefined) pageCache.delete(oldest);
    }
    pageCache.set(cacheKey, {
      value: result,
      expiresAt: Date.now() + (finalItems.length ? CACHE_TTL_MS : 30_000),
    });

    return result;
  }).catch((error: unknown) => {
    if (error instanceof AniListCatalogError && error.transient) {
      if (cached?.value.items.length && Date.now() - cached.expiresAt < 24 * 60 * 60_000) {
        console.warn('[catalog] Serving stale page after transient AniList failure', { media, page: safePage, reason: error.message });
        return { ...cached.value, stale: true };
      }
      // Fall back to already-cached local/SQLite catalog items when pageCache is cold during an AniList 429/outage
      const dbItems: StoryItem[] = [];
      if (!process.env.VITEST) {
        try {
          const dbType =
            media === 'donghua' ? 'anime' : media === 'all' ? undefined : (media as MediaType);
          dbItems.push(...getPokayoriDb().listItems(dbType));
        } catch {
          // Ignore DB unavailability
        }
      }
      const rawLocalPool = dedupeStories([
        ...dynamicStoryIndex.values(),
        ...dbItems,
        ...CURATED_STORIES,
      ]);
      const fallbackSearch = catalogSearch(trimmedQ.toLowerCase(), rawLocalPool);
      const localPool = rawLocalPool.filter((item) => {
        if (media !== 'all' && !matchesDisplayCategory(item, media)) return false;
        if (tab === 'watch' && (item.mediaType === 'manga' || item.mediaType === 'manhwa')) return false;
        if (tab === 'read' && item.mediaType !== 'manga' && item.mediaType !== 'manhwa') return false;
        if (status !== 'all' && item.status !== status) return false;
        if (status !== 'upcoming' && item.status === 'upcoming') return false;
        if (!trimmedQ && !item.coverImage) return false;
        if (year && item.year !== year) return false;
        if (mood !== 'all' && !item.moods.includes(mood)) return false;
        if (trimmedGenre && !item.genres.some((g) => g.toLowerCase() === trimmedGenre.toLowerCase())) return false;
        if (trimmedQ && fallbackSearch.score(item) <= 0) return false;
        return true;
      });
      if (localPool.length > 0) {
        const sortedFallback = sortStories(localPool, sort);
        const start = (safePage - 1) * safePerPage;
        const pageItems = sortedFallback.slice(start, start + safePerPage);
        if (pageItems.length > 0) {
          console.warn('[catalog] Serving local cached catalog fallback after transient AniList failure', {
            media, page: safePage, count: pageItems.length, reason: error.message,
          });
          return {
            items: pageItems,
            total: sortedFallback.length,
            hasMore: start + safePerPage < sortedFallback.length,
            page: safePage,
            stale: true,
          };
        }
      }
    }
    throw error;
  });
}

export function getStoryById(id: string): StoryItem | null {
  const curated = CURATED_STORIES.find((s) => s.id === id || s.slug === id);
  if (curated) return curated;
  const dynamicMatch = dynamicStoryIndex.get(id);
  if (dynamicMatch) return dynamicMatch;
  if (!process.env.VITEST) {
    try {
      const dbMatch = getPokayoriDb().getItemById(id);
      if (dbMatch) return dbMatch;
    } catch {
      // Ignore DB lookup errors
    }
  }
  return null;
}

export function getStoryDetail(id: string): StoryDetailPayload | null {
  const story = getStoryById(id);
  if (!story) return null;

  const siblings = story.franchiseId
    ? CURATED_STORIES.filter(
        (s) => s.franchiseId === story.franchiseId && s.id !== story.id
      )
    : [];

  const bridges = CURATED_BRIDGES.filter((b) => b.fromStoryId === story.id)
    .map((b) => {
      const targetStory = getStoryById(b.toStoryId);
      return targetStory ? { ...b, targetStory } : null;
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  // Cross-media "Same Vibe" recommendations: prioritize shared moods across OTHER mediums
  const recommendations = CURATED_STORIES.filter(
    (candidate) =>
      candidate.id !== story.id &&
      candidate.franchiseId !== story.franchiseId &&
      candidate.moods.some((m) => story.moods.includes(m))
  )
    .sort((a, b) => {
      const aCross = a.mediaType !== story.mediaType ? 1 : 0;
      const bCross = b.mediaType !== story.mediaType ? 1 : 0;
      if (aCross !== bCross) return bCross - aCross;
      const aOverlap = a.moods.filter((m) => story.moods.includes(m)).length;
      const bOverlap = b.moods.filter((m) => story.moods.includes(m)).length;
      return bOverlap - aOverlap || (b.rating ?? 0) - (a.rating ?? 0);
    })
    .slice(0, 6);

  return {
    story,
    siblings,
    bridges,
    recommendations,
  };
}
