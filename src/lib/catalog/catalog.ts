import { CURATED_BRIDGES, CURATED_STORIES } from '@/data/curatedCatalog';
import { getEnrichedCuratedStories } from '@/lib/catalog/coverEnricher';
import { getPokayoriDb } from '@/lib/db/sqlite';
import { searchAniList } from '@/lib/api/anilist';
import { searchTmdbMovies, searchTmdbTv } from '@/lib/api/tmdb';
import type { MediaType, MoodTag, StoryDetailPayload, StoryItem, StoryReleaseStatus } from '@/types/story';

export type CatalogSort = 'recommended' | 'rating' | 'newest' | 'title';

export interface CatalogQueryOptions {
  q?: string;
  media?: MediaType | 'all';
  mood?: MoodTag | 'all';
  sort?: CatalogSort;
  status?: StoryReleaseStatus|'all';
  includeLive?: boolean;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const searchCache = new Map<string, CacheEntry<StoryItem[]>>();
const dynamicStoryIndex = new Map<string, StoryItem>();
let discoveryCache:CacheEntry<StoryItem[]>|undefined;
let discoveryPending:Promise<StoryItem[]>|undefined;
async function getDiscovery():Promise<StoryItem[]> {
  if(discoveryCache && discoveryCache.expiresAt>Date.now()) return discoveryCache.value;
  if(discoveryPending) return discoveryPending;
  discoveryPending=Promise.all([
    searchAniList('','anime',true),searchAniList('','manga',true),searchAniList('','manhwa',true),searchTmdbMovies('',true),searchTmdbTv('',true)
  ]).then(groups=>{
    const items=dedupeStories(groups.flat());
    const known=new Set(CURATED_STORIES.map(item=>item.mediaType+':'+item.title.toLowerCase().trim()));
    const result:StoryItem[]=[];
    for(const item of items){
      if(known.has(item.mediaType+':'+item.title.toLowerCase().trim())) continue;
      let saved=item;
      try{
        if(!process.env.VITEST){
          const db=getPokayoriDb();
          const entry=db.upsertMediaItem(item);
          if(entry.id!==item.id) saved={...item,id:entry.id,slug:entry.id};
        }
      }catch { /* Keep the title usable in this process if persistence is unavailable. */ }
      dynamicStoryIndex.set(saved.id,saved);
      result.push(saved);
    }
    discoveryCache={value:result,expiresAt:Date.now()+(result.length?15*60_000:60_000)};
    return result;
  }).finally(()=>{discoveryPending=undefined;});
  return discoveryPending;
}

export function registerDynamicStories(items: StoryItem[]) {
  for (const item of items) {
    dynamicStoryIndex.set(item.id, item);
  }
}

export function clearCatalogCache() {
  searchCache.clear();
  dynamicStoryIndex.clear();
  discoveryCache=undefined;
}

function dedupeStories(items: StoryItem[]): StoryItem[] {
  const seen = new Set<string>();
  const result: StoryItem[] = [];
  for (const item of items) {
    const key = `${item.mediaType}:${item.title.toLowerCase().trim()}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

function sortStories(items: StoryItem[], sort: CatalogSort): StoryItem[] {
  const copy = [...items];
  switch (sort) {
    case 'rating':
      return copy.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    case 'newest':
      return copy.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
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
  const cacheKey = `${trimmedQuery}|${media}|${mood}|${sort}|${status}|${includeLive}`;
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const curatedBase = await getEnrichedCuratedStories();
  const scrapedBase = readScrapedItemsSafe();
  let pool: StoryItem[] = dedupeStories([...curatedBase, ...scrapedBase]);

  if(includeLive && !trimmedQuery){
    const discovered=await getDiscovery();
    pool=dedupeStories([...curatedBase,...discovered,...scrapedBase]);
  }

  // Fetch live results when user enters a search query
  if (includeLive && trimmedQuery.length >= 2) {
    const mediaFilter = media === 'all' ? undefined : media;
    const [aniListItems, tmdbMovieItems, tmdbTvItems] = await Promise.all([
      media === 'movie' || media === 'tv'
        ? Promise.resolve([])
        : searchAniList(trimmedQuery, mediaFilter),
      media === 'all' || media === 'movie' ? searchTmdbMovies(trimmedQuery) : Promise.resolve([]),
      media === 'all' || media === 'tv' ? searchTmdbTv(trimmedQuery) : Promise.resolve([]),
    ]);
    const tmdbItems = [...tmdbTvItems, ...tmdbMovieItems];

    for (const item of [...aniListItems, ...tmdbItems]) {
      dynamicStoryIndex.set(item.id, item);
    }
    pool = dedupeStories([...curatedBase, ...scrapedBase, ...aniListItems, ...tmdbItems]);
  }

  const filtered = pool.filter((item) => {
    if (media !== 'all' && item.mediaType !== media) return false;
    if(status!=='all' && item.status!==status) return false;
    if (mood !== 'all' && !item.moods.includes(mood)) return false;
    if (trimmedQuery) {
      const haystack = [
        item.title,
        item.nativeTitle ?? '',
        item.synopsis,
        ...item.genres,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(trimmedQuery)) return false;
    }
    return true;
  });

  const sorted = sortStories(filtered, sort);
  searchCache.set(cacheKey, { value: sorted, expiresAt: Date.now() + CACHE_TTL_MS });
  return sorted;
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
