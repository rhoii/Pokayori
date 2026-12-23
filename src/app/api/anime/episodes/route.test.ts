import { afterEach, describe, expect, it, vi } from 'vitest';
import { GET } from './route';

const resolve = vi.hoisted(() => vi.fn());
vi.mock('@/lib/streaming/anime-metadata', () => ({ resolveAnimeCrossMapping: resolve }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  resolve.mockReset();
});

describe('anime episode artwork endpoint', () => {
  it('does not cache an empty upstream result', async () => {
    resolve.mockResolvedValue({ episodes: [], episodeCount: 0 });
    const response = await GET(new Request('https://example.org/api/anime/episodes?anilistId=123'));
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
  it('returns only matching season artwork from a batch lookup', async () => {
    vi.stubEnv('TMDB_API_KEY', 'test');
    const fetchMock = vi.fn(async () => Response.json({ episodes: [
      { episode_number: 1, name: 'Return', air_date: '2024-10-02', still_path: '/return.jpg' },
      { episode_number: 2, name: 'Other', air_date: '2024-10-03', still_path: '/other.jpg' },
    ] }));
    vi.stubGlobal('fetch', fetchMock);
    resolve.mockResolvedValue({
      episodeTmdbId: 456, episodeCount: 2, episodes: [
        { episodeNumber: 1, providerSeasonNumber: 3, providerEpisodeNumber: 1,
          title: 'Return', airDate: '2024-10-02', image: 'https://example.org/first.jpg', isSpecial: false },
        { episodeNumber: 2, providerSeasonNumber: 3, providerEpisodeNumber: 2,
          title: 'Unrelated', airDate: '2024-10-04', isSpecial: false },
      ],
    });
    const result = await (await GET(new Request('https://example.org/api/anime/episodes?anilistId=123'))).json();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/season/3?'), expect.any(Object));
    expect(result.episodes[0].fallbackImage).toBe('https://image.tmdb.org/t/p/w300/return.jpg');
    expect(result.episodes[1].image).toBeNull();
  });

  it('keeps standalone specials separate from regular episodes', async () => {
    vi.stubEnv('TMDB_API_KEY', '');
    resolve.mockResolvedValue({ episodeCount: 0, episodes: [
      { episodeNumber: 1, image: 'https://example.org/special.jpg', isSpecial: true },
    ] });
    const base = 'https://example.org/api/anime/episodes?anilistId=123';
    const regular = await (await GET(new Request(base))).json();
    const special = await (await GET(new Request(base + '&format=OVA'))).json();
    expect(regular.episodes).toEqual([]);
    expect(special.episodes[0].image).toBe('https://example.org/special.jpg');
  });
});
