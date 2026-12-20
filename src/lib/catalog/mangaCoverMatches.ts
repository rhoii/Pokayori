import type { AniListMediaNode } from '@/lib/api/anilist';
import { normalizeMangaTitle } from '@/lib/manga/matcher';
import { sanitizeExternalUrl } from '@/lib/utils/sanitize';

type CoverQuery = { id: string; titles: string[]; country: 'JP' | 'KR' };
type CacheValue = { cover: string | null; expires: number };
const cache = new Map<string, CacheValue>();
const BATCH_SIZE = 8;

export function matchMangaCover(query: CoverQuery, nodes: AniListMediaNode[]): string | null {
  const titles = new Set(query.titles.map(normalizeMangaTitle).filter(Boolean));
  const matches = nodes.filter(node => {
    if (node.type !== 'MANGA' || node.countryOfOrigin !== query.country || node.isAdult) return false;
    const names = [node.title?.english, node.title?.romaji, node.title?.native, ...(node.synonyms ?? [])];
    return names.some(name => typeof name === 'string' && titles.has(normalizeMangaTitle(name)));
  });
  const unique = new Map(matches.map(node => [node.id, node]));
  if (unique.size !== 1) return null;
  const node = [...unique.values()][0];
  return sanitizeExternalUrl(node.coverImage?.extraLarge) ?? sanitizeExternalUrl(node.coverImage?.large);
}

// Batch exact-title lookups. Ambiguous matches never replace the source artwork.
export async function findMangaCoverMatches(queries: CoverQuery[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const pending: CoverQuery[] = [];
  for (const query of queries) {
    if (!query.titles.some(t => t.trim())) continue;
    const key = JSON.stringify([query.country, query.titles]);
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) {
      if (hit.cover) result.set(query.id, hit.cover);
    } else pending.push(query);
  }

  for (let start = 0; start < pending.length; start += BATCH_SIZE) {
    const batch = pending.slice(start, start + BATCH_SIZE);
    const variables: Record<string, string> = {};
    const declarations: string[] = [];
    const fields = batch.map((query, i) => {
      variables['q' + i] = query.titles[0];
      declarations.push('$q' + i + ': String!');
      return 'm' + i + ': Page(page: 1, perPage: 8) { media(search: $q' + i +
        ', type: MANGA, countryOfOrigin: ' + query.country +
        ', isAdult: false) { id type countryOfOrigin isAdult title { english romaji native } synonyms coverImage { extraLarge large } } }';
    });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      const response = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query: 'query (' + declarations.join(', ') + ') { ' + fields.join(' ') + ' }', variables }),
        signal: controller.signal,
      });
      if (!response.ok) continue;
      const data = await response.json() as {
        data?: Record<string, { media?: AniListMediaNode[] }>;
        errors?: unknown[];
      };
      if (!data.data || data.errors?.length) continue;
      batch.forEach((query, i) => {
        const cover = matchMangaCover(query, data.data?.['m' + i]?.media ?? []);
        if (cover) result.set(query.id, cover);
        if (cache.size >= 500) cache.delete(cache.keys().next().value!);
        cache.set(JSON.stringify([query.country, query.titles]), {
          cover, expires: Date.now() + (cover ? 6 * 60 * 60_000 : 15 * 60_000),
        });
      });
    } catch {
      // A failed lookup is not cached; retain the original source cover.
    } finally {
      clearTimeout(timer);
    }
  }
  return result;
}
