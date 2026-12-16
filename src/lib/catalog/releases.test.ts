// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { normalizeAniListMedia } from '../api/anilist';
import { mapTmdbStatus, normalizeTmdbTv } from '../api/tmdb';
import { formatUnitText } from '../utils/sanitize';
import { clearCatalogCache, queryCatalog } from './catalog';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  clearCatalogCache();
});

it('keeps episode schedules separate from totals and preserves publication status', () => {
  expect(normalizeAniListMedia({ id: 1, type: 'ANIME', status: 'RELEASING', nextAiringEpisode: { episode: 8 } }))
    .toMatchObject({ totalUnits: null, status: 'ongoing' });
  expect(normalizeAniListMedia({ id: 2, type: 'MANGA', status: 'HIATUS', chapters: null }))
    .toMatchObject({ totalUnits: null, status: 'hiatus' });
  expect(normalizeAniListMedia({ id: 3, type: 'MANGA', countryOfOrigin: 'KR', status: 'FINISHED', chapters: 130 }))
    .toMatchObject({ totalUnits: 130, mediaType: 'manhwa', status: 'completed' });
  expect(formatUnitText(130, 'ch', 'completed')).toBe('130 ch · Completed');
  expect(formatUnitText(null, 'eps', 'ongoing')).toBe('Ongoing');
});

it('does not assume a series ended or confuse cancellation with completion', () => {
  expect(normalizeTmdbTv({ id: 1, name: 'Example' }).status).toBe('unknown');
  expect(mapTmdbStatus('Canceled')).toBe('cancelled');
  expect(mapTmdbStatus('Returning Series')).toBe('ongoing');
  expect(mapTmdbStatus('In Production', '2021-11-01')).toBe('ongoing');
});

it('checks results beyond the first three before filtering by status', async () => {
  vi.stubEnv('TMDB_API_KEY', 'test');
  const results = [1, 2, 3, 4].map(id => ({ id, name: 'Example ' + id }));
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const id = Number(url.match(/tv\/(\d+)/)?.[1]);
    return Response.json(id ? { ...results[id - 1], status: id === 4 ? 'Ended' : 'Returning Series',
      number_of_episodes: 12 } : { results });
  }));
  const items = await queryCatalog({ q: 'example', media: 'tv', includeLive: true, status: 'completed' });
  expect(items).toMatchObject([{ id: 'tmdb-tv-4', totalUnits: 12 }]);
});
