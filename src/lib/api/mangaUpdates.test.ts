import { describe, expect, it } from 'vitest';
import {
  matchLiveCheckpointForAnime,
  parseMangaUpdatesAnimeEnd,
} from './mangaUpdates';

describe('MangaUpdates anime checkpoint parsing & matching', () => {
  it('parses multi-season Black Clover S1 and S2 end chapters cleanly', () => {
    const entries = parseMangaUpdatesAnimeEnd('Vol 27, Chap 270 (S1) / Vol 33, Chap 333 (S2)');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ seasonNumber: 1, endsAtChapter: 270, continueChapter: 271 });
    expect(entries[1]).toMatchObject({ seasonNumber: 2, endsAtChapter: 333, continueChapter: 334 });

    const s2 = matchLiveCheckpointForAnime(entries, {
      id: 'anilist-anime-999999',
      title: 'Black Clover Season 2',
      nativeTitle: 'ブラッククローバー 第2期',
      mediaType: 'anime',
    });
    expect(s2).toMatchObject({ seasonLabel: 'Season 2', endsAtChapter: 333, continueChapter: 334 });
  });

  it('handles skip notes, partial page endings, and canon movies accurately', () => {
    const spy = parseMangaUpdatesAnimeEnd(
      'Vol 7, Chap 38 (S1P2) / Vol 9, Chap 59 (S2) / Vol 13, Chap 87 (S3) Skips Chap 62.5, 68-68.5, 78'
    );
    expect(spy.map((e) => [e.seasonLabel, e.endsAtChapter, e.continueChapter])).toEqual([
      ['Season 1 Part 2', 38, 39],
      ['Season 2', 59, 60],
      ['Season 3', 87, 88],
    ]);

    const jjk = parseMangaUpdatesAnimeEnd(
      'Vol 8, Chap 63 (S1) / Vol 16, Chap 137 (S2) / Vol 21, Chap 181 Page 14 (S3)'
    );
    expect(jjk[2]).toMatchObject({ seasonNumber: 3, endsAtChapter: 181, continueChapter: 181 });

    const csm = parseMangaUpdatesAnimeEnd(
      'Vol 5, Chap 38 (S1) Skips most of Chap 2 / Vol 6, Chap 52 (Reze Movie)'
    );
    const movieMatch = matchLiveCheckpointForAnime(csm, {
      id: 'anilist-anime-171627',
      title: 'Chainsaw Man – The Movie: Reze Arc',
      mediaType: 'anime',
      animeFormat: 'MOVIE',
    });
    expect(movieMatch).toMatchObject({ isMovie: true, endsAtChapter: 52, continueChapter: 53 });

    // Non-canon filler film should NOT match Reze Movie
    const filler = matchLiveCheckpointForAnime(csm, {
      id: 'anilist-anime-123456',
      title: 'SPY x FAMILY CODE: White',
      mediaType: 'anime',
      animeFormat: 'MOVIE',
    });
    expect(filler).toBeNull();
  });

  it('never falls back to Season 1 when an unmapped newer season has no entry', () => {
    const entries = parseMangaUpdatesAnimeEnd('Vol 7, Chap 60 (S1)');
    const s3 = matchLiveCheckpointForAnime(entries, {
      id: 'anilist-anime-999',
      title: 'Frieren Season 3',
      mediaType: 'anime',
    });
    expect(s3).toBeNull();
  });
});
