import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { normalizeAniListMedia } from '@/lib/api/anilist';
import { normalizeTmdbMovie, searchTmdbMovies } from '@/lib/api/tmdb';
import { clearCatalogCache, getStoryDetail, queryCatalog } from '@/lib/catalog/catalog';
import { sanitizeExternalUrl, sanitizeSynopsis } from '@/lib/utils/sanitize';

describe('Phase 02 — Unified Data Layer & API Connectors', () => {
  beforeEach(() => {
    clearCatalogCache();
    vi.restoreAllMocks();
  });

  it('includes at least 24 curated stories spanning all 4 mediums', () => {
    expect(CURATED_STORIES.length).toBeGreaterThanOrEqual(24);
    const counts = { movie: 0, tv: 0, anime: 0, manga: 0, manhwa: 0 };
    for (const s of CURATED_STORIES) counts[s.mediaType] += 1;
    expect(counts.movie).toBeGreaterThanOrEqual(5);
    expect(counts.anime).toBeGreaterThanOrEqual(5);
    expect(counts.manga).toBeGreaterThanOrEqual(5);
    expect(counts.manhwa).toBeGreaterThanOrEqual(5);
  });

  it('sanitizes HTML synopses and rejects unsafe URL protocols', () => {
    expect(sanitizeSynopsis('<b>Hello</b><br/>World &amp; &quot;Friends&quot;')).toBe(
      'Hello\nWorld & "Friends"'
    );
    expect(sanitizeSynopsis(null)).toContain('No synopsis available');
    expect(sanitizeExternalUrl('https://anilist.co/anime/1')).toBe('https://anilist.co/anime/1');
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeExternalUrl('http://insecure.example.com')).toBeNull();
  });

  it('normalizes AniList Korean manhwa and Japanese manga cleanly', () => {
    const manhwa = normalizeAniListMedia({
      id: 999,
      type: 'MANGA',
      countryOfOrigin: 'KR',
      title: { english: null, romaji: 'Solo Leveling', native: '나 혼자만 레벨업' },
      startDate: { year: 2018 },
      status: 'FINISHED',
      averageScore: 87,
      coverImage: { large: null },
      description: '<i>Weakest</i> hunter<br>rises.',
      genres: ['Action', 'Fantasy'],
      chapters: 200,
      siteUrl: 'https://anilist.co/manga/999',
    });

    expect(manhwa.mediaType).toBe('manhwa');
    expect(manhwa.rating).toBe(8.7);
    expect(manhwa.coverImage).toBeNull();
    expect(manhwa.synopsis).toBe('Weakest hunter\nrises.');
  });

  it('normalizes TMDB movies and gracefully skips fetch when TMDB_API_KEY is unset', async () => {
    const originalKey = process.env.TMDB_API_KEY;
    delete process.env.TMDB_API_KEY;

    const results = await searchTmdbMovies('Parasite');
    expect(results).toEqual([]);

    const normalized = normalizeTmdbMovie({
      id: 496243,
      title: 'Parasite',
      original_title: '기생충',
      release_date: '2019-05-30',
      vote_average: 8.51,
      poster_path: '/7IiTTgloJzvGI1TAYymCfbfl3vT.jpg',
      overview: null,
    });
    expect(normalized.mediaType).toBe('movie');
    expect(normalized.year).toBe(2019);
    expect(normalized.rating).toBe(8.5);

    if (originalKey) process.env.TMDB_API_KEY = originalKey;
  });

  it('resolves JoJo part numbers to arcs across anime and manga without matching unrelated titles', async () => {
    const media = [
      { id: 1, type: 'ANIME', title: { english: "JoJo's Bizarre Adventure: STONE OCEAN Part 2" } },
      { id: 2, type: 'MANGA', title: { english: 'JoJo’s Bizarre Adventure Part 6: Stone Ocean' } },
      { id: 3, type: 'ANIME', title: { english: 'Stone Ocean' } },
    ];
    const request = vi.fn(async () => Response.json({ data: { Page: { media } } }));
    vi.stubGlobal('fetch', request);
    try {
      const items = await queryCatalog({ q: 'jojo part 6' });
      expect(request).toHaveBeenCalledWith(expect.stringContaining('anilist'), expect.objectContaining({
        body: expect.stringContaining('"search":"stone ocean"'),
      }));
      expect(items.map(item => item.mediaType)).toEqual(['anime', 'manga']);
      expect(await queryCatalog({ q: 'JJBA pt. 6', media: 'manga' })).toHaveLength(1);
      expect(await queryCatalog({ q: 'jojo part 2', media: 'anime' })).toHaveLength(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('matches non-adjacent title words without requiring punctuation', async () => {
    const items = await queryCatalog({ q: 'frieren journey', includeLive: false });
    expect(items.some(item => item.id === 'frieren-anime')).toBe(true);
  });

  it('falls back cleanly to curated catalog when external fetch fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network offline')));
    const items = await queryCatalog({ q: 'Frieren', includeLive: true });
    expect(items.length).toBeGreaterThanOrEqual(2);
    expect(items.some((i) => i.mediaType === 'anime')).toBe(true);
    expect(items.some((i) => i.mediaType === 'manga')).toBe(true);
  });

  it('returns siblings, bridges, and cross-media recommendations in getStoryDetail', () => {
    const detail = getStoryDetail('frieren-anime');
    expect(detail).not.toBeNull();
    expect(detail?.siblings.some((s) => s.id === 'frieren-manga')).toBe(true);
    expect(detail?.bridges.length).toBe(1);
    expect(detail?.bridges[0].targetStory.id).toBe('frieren-manga');
    expect(detail?.recommendations.every((r) => r.id !== 'frieren-anime')).toBe(true);
    expect(getStoryDetail('does-not-exist')).toBeNull();
  });
});

it('adds trending anime, manga and manhwa to the catalog without a search term',async()=>{
  const originalKey=process.env.TMDB_API_KEY;
  delete process.env.TMDB_API_KEY;
  clearCatalogCache();
  const mock=vi.fn(async(_url:string,init:RequestInit)=>{
    const {variables}=JSON.parse(String(init.body));
    const id=variables.type==='ANIME'?90001:variables.country==='KR'?90002:90003;
    return Response.json({data:{Page:{media:[{id,type:variables.type,countryOfOrigin:variables.country??'JP',title:{english:'Discovery '+id},status:'RELEASING'}]}}});
  });
  vi.stubGlobal('fetch',mock);
  try{
    const items=await queryCatalog({includeLive:true});
    expect(items.find(x=>x.title==='Discovery 90001')?.mediaType).toBe('anime');
    expect(items.find(x=>x.title==='Discovery 90002')?.mediaType).toBe('manhwa');
    expect(items.find(x=>x.title==='Discovery 90003')?.mediaType).toBe('manga');
    expect(mock).toHaveBeenCalledTimes(3);
    expect(getStoryDetail('anilist-manhwa-90002')?.story.title).toBe('Discovery 90002');
  } finally{
    if(originalKey!==undefined) process.env.TMDB_API_KEY=originalKey;
    vi.unstubAllGlobals();
    clearCatalogCache();
  }
});
