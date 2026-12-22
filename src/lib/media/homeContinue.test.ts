import { beforeEach, describe, expect, it } from 'vitest';
import type { ShelfEntry, StoryItem } from '@/types/story';
import { homeContinueEntries, prepareContinueResume, readContinueSignals, sortByContinueActivity } from './homeContinue';
import { recordAnimePlayback } from './animeProgress';
import { saveMovieTvProgress } from './movieTvProgress';

const story = (id: string, mediaType: StoryItem['mediaType']) => ({
  id, title: id, mediaType, coverImage: null, totalUnits: 24,
  unitLabel: mediaType === 'manga' || mediaType === 'manhwa' ? 'ch' : 'eps',
}) as StoryItem;

beforeEach(() => localStorage.clear());

describe('Home continue progress', () => {
  it('orders mixed video formats by playback activity before limiting, and moves a resumed story first', () => {
    const items = [
      story('tmdb-tv-1399', 'tv'), story('apothecary-anime', 'anime'),
      story('one-piece-anime', 'anime'), story('anilist-anime-5114', 'anime'),
      story('tmdb-movie-27205', 'movie'),
    ];
    const entries = items.map((item, index) => ({
      storyId: item.id, title: item.title, mediaType: item.mediaType, status: 'in_progress',
      updatedAt: new Date(9000 - index * 1000).toISOString(),
    })) as ShelfEntry[];
    const times = [1000, 2000, 3000, 500, 1500];
    saveMovieTvProgress({ type: 'tv', id: 1399, storyId: items[0].id, season: 6, episode: 2 }, 120, 1400, false, times[0]);
    for (const index of [1, 2, 3]) recordAnimePlayback(items[index], 1, 4, 120, 1400, times[index]);
    saveMovieTvProgress({ type: 'movie', id: 27205, storyId: items[4].id, season: 1, episode: 1 }, 120, 1400, false, times[4]);
    recordAnimePlayback(items[3], 1, 4, 240, 1400, 4000);
    const expected = [items[3], items[2], items[1], items[4], items[0]].map(item => item.id);
    const signals = readContinueSignals(localStorage);
    expect(sortByContinueActivity(entries, signals).map(e => e.storyId)).toEqual(expected);
    expect(homeContinueEntries(entries, signals, new Map()).map(e => e.storyId)).toEqual(expected);
    // Re-read persisted storage as on a fresh page load.
    expect(sortByContinueActivity(entries, readContinueSignals(localStorage)).map(e => e.storyId)).toEqual(expected);
    expect(signals.find(s => s.id === items[3].id)).toMatchObject({ episode: 4, updatedAt: 4000 });
  });

  it('does not promote a video for a repeated save of the same paused position', () => {
    const identity = { type: 'tv' as const, id: 1399, storyId: 'tmdb-tv-1399', season: 6, episode: 2 };
    saveMovieTvProgress(identity, 120, 1400, false, 1000);
    saveMovieTvProgress(identity, 120, 1400, false, 9000);
    expect(readContinueSignals(localStorage)[0].updatedAt).toBe(1000);
  });
  it('recovers anime progress without a shelf entry and keeps TV/movie entries', () => {
    const ids = ['frieren-anime', 'anilist-anime-5114'];
    for (const id of ids) {
      localStorage.setItem('pokayori:watch-progress:' + id, JSON.stringify({
        '1:4': { status: 'in_progress', progress: 0.28, updatedAt: 1000 },
      }));
      localStorage.setItem('pokayori:play:' + id + ':episode', '4');
      localStorage.setItem('pokayori:animepahe:' + id + ':4', '321');
    }
    const entries = [
      { storyId: 'tmdb-tv-1399', mediaType: 'tv', status: 'in_progress', updatedAt: '2026-01-01' },
      { storyId: 'spirited-away-movie', mediaType: 'movie', status: 'in_progress', updatedAt: '2026-01-02' },
    ] as ShelfEntry[];
    const stories = new Map(ids.map(id => [id, story(id, 'anime')]));
    const signals = readContinueSignals(localStorage);
    expect(signals.map(s => [s.id, s.episode, s.fraction])).toEqual(ids.map(id => [id, 4, 0.28]));
    expect(homeContinueEntries(entries, signals, stories).map(e => e.storyId))
      .toEqual(expect.arrayContaining([...ids, 'tmdb-tv-1399', 'spirited-away-movie']));
    prepareContinueResume(localStorage, signals[0]);
    expect(localStorage.getItem('pokayori:play:frieren-anime:episode')).toBe('4');
  });

  it('recovers unfinished manga and manhwa pages, excluding finished chapters', () => {
    for (const id of ['manga', 'manhwa']) {
      localStorage.setItem('pokayori:chapter:' + id, 'a');
      localStorage.setItem('pokayori:chapter:' + id + ':resume-number', '12');
      localStorage.setItem('pokayori:reader:' + id + ':97', '5');
    }
    expect(readContinueSignals(localStorage).map(s => s.id)).toEqual(['manga', 'manhwa']);
    localStorage.setItem('pokayori:reader:done:manhwa:97', '1');
    const signals = readContinueSignals(localStorage);
    expect(signals).toEqual([{ id: 'manga', kind: 'read', chapter: '12', page: 5, updatedAt: 0 }]);
    const stories = new Map([['manga', story('manga', 'manga')]]);
    expect(homeContinueEntries([], signals, stories)[0].mediaType).toBe('manga');
  });

  it('does not include merely selected episodes or dismissed entries', () => {
    localStorage.setItem('pokayori:watch-progress:frieren', JSON.stringify({
      '1:1': { status: 'in_progress' }, '1:2': { status: 'watched', progress: 1 },
    }));
    expect(readContinueSignals(localStorage)).toEqual([]);
    const dismissed = { storyId: 'frieren', status: 'plan_to', continueDismissed: true } as ShelfEntry;
    expect(homeContinueEntries([dismissed], [{ id: 'frieren', kind: 'watch', episode: 2, updatedAt: 0 }],
      new Map([['frieren', story('frieren', 'anime')]]))).toEqual([]);
  });
});
