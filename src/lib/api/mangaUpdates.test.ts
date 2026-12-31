import { describe, expect, it } from 'vitest';
import {
  matchLiveCheckpointForAnime,
  parseMangaUpdatesAnimeEnd,
  rankMangaUpdatesCandidates,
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

  it('matches Part 1 to an unsplit season entry when no Part 2 exists yet (e.g. JJK S3 Part 1)', () => {
    const jjk = parseMangaUpdatesAnimeEnd(
      'Vol 8, Chap 63 (S1) / Vol 16, Chap 137 (S2) / Vol 21, Chap 181 Page 14 (S3)'
    );
    const s3Part1 = matchLiveCheckpointForAnime(
      jjk,
      {
        id: 'anilist-anime-172463',
        title: 'JUJUTSU KAISEN Season 3: The Culling Game Part 1',
        mediaType: 'anime',
      },
      [
        { id: 'anilist-anime-113415', title: 'JUJUTSU KAISEN', coverImage: null, format: 'TV', season: 1, part: null, group: 'season' },
        { id: 'anilist-anime-145064', title: 'JUJUTSU KAISEN Season 2', coverImage: null, format: 'TV', season: 2, part: null, group: 'season' },
        { id: 'anilist-anime-172463', title: 'JUJUTSU KAISEN Season 3: The Culling Game Part 1', coverImage: null, format: 'TV', season: 3, part: 1, group: 'season' },
      ]
    );
    expect(s3Part1).toMatchObject({ seasonNumber: 3, endsAtChapter: 181, continueChapter: 181 });

    // If Part 2 already exists in animeSeasons, Part 1 should NOT claim the whole-season end
    const blockedWhenPart2Exists = matchLiveCheckpointForAnime(
      jjk,
      {
        id: 'anilist-anime-172463',
        title: 'JUJUTSU KAISEN Season 3: The Culling Game Part 1',
        mediaType: 'anime',
      },
      [
        { id: 'anilist-anime-172463', title: 'JUJUTSU KAISEN Season 3: The Culling Game Part 1', coverImage: null, format: 'TV', season: 3, part: 1, group: 'season' },
        { id: 'anilist-anime-999999', title: 'JUJUTSU KAISEN Season 3: The Culling Game Part 2', coverImage: null, format: 'TV', season: 3, part: 2, group: 'season' },
      ]
    );
    expect(blockedWhenPart2Exists).toBeNull();
  });

  it('uses hit_title and penalizes spinoffs/artbooks when ranking MangaUpdates candidates', () => {
    const blueBox = rankMangaUpdatesCandidates(
      [
        { record: { series_id: 8517620677, title: 'Ao no Hako', year: '2021', bayesian_rating: 7.74 }, hit_title: 'Blue Box' },
        { record: { series_id: 68451837228, title: 'Souchou Shihatsu', year: '2022', bayesian_rating: 0 }, hit_title: 'Blue Box Briefing' },
      ],
      ['Blue Box'],
      2021
    );
    expect(blueBox[0].record.series_id).toBe(8517620677);
    expect(blueBox[0].score).toBeGreaterThanOrEqual(1);

    const frieren = rankMangaUpdatesCandidates(
      [
        { record: { series_id: 3636063853, title: 'Sousou no Frieren: Betsutan', year: '2026', bayesian_rating: 6.24 }, hit_title: "Frieren: Beyond Journey's End - Another Story" },
        { record: { series_id: 66296374554, title: 'Sousou no Frieren', year: '2020', bayesian_rating: 8.6 }, hit_title: "Frieren: Beyond Journey's End" },
      ],
      ["Frieren: Beyond Journey's End", 'Sousou no Frieren'],
      2020
    );
    expect(frieren[0].record.series_id).toBe(66296374554);
  });

  it('parses plural chapter ranges like Chaps 62-63', () => {
    const parsed = parseMangaUpdatesAnimeEnd('Vol 8, Chaps 62-63 (S1)');
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ seasonNumber: 1, endsAtChapter: 63, continueChapter: 64 });
  });

  it('parses Light Novel volume-only endpoints like Sword Art Online and Re:Zero', () => {
    const sao = parseMangaUpdatesAnimeEnd('Vol 4 (S1) / Vol 8 (S2) / Vol 18 (S3P3)');
    expect(sao).toHaveLength(3);
    expect(sao[1]).toMatchObject({
      seasonNumber: 2,
      unit: 'volume',
      endsAtVolume: 8,
      continueVolume: 9,
    });
    const saoS2 = matchLiveCheckpointForAnime(sao, {
      id: 'anilist-anime-20594',
      title: 'Sword Art Online II',
      mediaType: 'anime',
    });
    expect(saoS2).toMatchObject({ seasonLabel: 'Season 2', endsAtVolume: 8, continueVolume: 9 });

    const ranked = rankMangaUpdatesCandidates(
      [
        { record: { series_id: 37280732469, title: 'Sword Art Online (Novel)', year: '2009', bayesian_rating: 7.4 }, hit_title: 'Sword Art Online (Novel)' },
        { record: { series_id: 56672934022, title: 'Sword Art Online Comic Anthology', year: '2012', bayesian_rating: 6.1 } },
      ],
      ['Sword Art Online'],
      2009
    );
    expect(ranked[0].record.series_id).toBe(37280732469);
    expect(ranked[0].score).toBeGreaterThanOrEqual(1);
  });
});
