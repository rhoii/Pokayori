import { describe, expect, it, vi } from 'vitest';
import type { StoryItem, StoryRelation } from '@/types/story';
import { resolveAnimeSeasons, seasonEntryLabel, seasonSelectOptions } from './animeSeasons';
import { seasonFromTitles } from '@/lib/media/animeSeasonMetadata';

type Link = [string, StoryRelation['relationType']];
type Fixture = { title: string; format?: string; links: Link[] };

function fixture(spec: Record<string, Fixture>) {
  const items = Object.fromEntries(Object.entries(spec).map(([id, item]) => [id, {
    id, title: item.title, animeFormat: item.format ?? 'TV', coverImage: null, mediaType: 'anime',
  } as StoryItem]));
  const data = (id: string) => ({
    media: items[id], relatedItems: [],
    relations: spec[id].links.map(([target, relationType]) => ({
      ...items[target], relationType, relationLabel: relationType, year: null, totalUnits: null, unitLabel: 'eps',
    } as StoryRelation)),
  });
  const fetch = vi.fn(async (id: string) => data(id));
  return { resolve: (id: string) => resolveAnimeSeasons(data(id), fetch), fetch };
}

describe('verified anime season chains', () => {
  it('shows catalog titles for unnumbered arcs and identifies movies and specials', () => {
    const base = { id: 'a', coverImage: null, format: 'TV', season: null, part: null, group: 'season' as const };
    for (const title of ['Mugen Train Arc', 'Entertainment District Arc', 'Swordsmith Village Arc', 'Hashira Training Arc']) {
      expect(seasonEntryLabel({ ...base, title })).toBe(title);
    }
    expect(seasonEntryLabel({ ...base, title: 'Original Series', season: 1 })).toBe('Season 1 — Original Series');
    expect(seasonEntryLabel({ ...base, title: 'Mugen Train', group: 'movie' })).toBe('Movie — Mugen Train');
    expect(seasonEntryLabel({ ...base, title: 'Bonus Episode', group: 'special' })).toBe('Special — Bonus Episode');
  });
  it('resolves an arc title through its prequel and keeps a spin-off separate', async () => {
    const f = fixture({
      original: { title: 'Tougen Anki', links: [['arc', 'SEQUEL'], ['mini', 'SPIN_OFF']] },
      arc: { title: 'TOUGEN ANKI: Nikko Kegon Falls Arc', links: [['original', 'PREQUEL']] },
      mini: { title: 'Onimomomomo', format: 'ONA', links: [['original', 'PARENT']] },
    });
    const entries = await f.resolve('arc');
    expect(entries.find((e) => e.id === 'arc')).toMatchObject({ season: null, group: 'season' });
    expect(entries.find((e) => e.id === 'original')?.season).toBeNull();
    expect(entries.find((e) => e.id === 'mini')).toMatchObject({ season: null, group: 'spin-off' });
  });

  it.each(['The Apothecary Diaries', 'Frieren: Beyond Journey’s End'])('orders explicit seasons for %s', async (title) => {
    const f = fixture({
      a: { title, links: [['b', 'SEQUEL']] },
      b: { title: `${title} 2nd Season`, links: [['a', 'PREQUEL'], ['c', 'SEQUEL']] },
      c: { title: `${title} 3rd Season`, links: [['b', 'PREQUEL']] },
    });
    expect((await f.resolve('c')).map((e) => e.season)).toEqual([null, 2, 3]);
  });

  it('orders unique subtitles from either end of a verified chain', async () => {
    const f = fixture({
      a: { title: 'Forest', links: [['b', 'SEQUEL']] },
      b: { title: 'Forest: Winter Arc', links: [['a', 'PREQUEL'], ['c', 'SEQUEL']] },
      c: { title: 'Forest: Dawn', links: [['b', 'PREQUEL']] },
    });
    for (const start of ['a', 'b', 'c']) {
      const entries = await f.resolve(start);
      expect(entries.map((e) => [e.id, e.season])).toEqual([['a', null], ['b', null], ['c', null]]);
    }
  });

  it('honors explicit numbering and keeps split cours in the same season', async () => {
    const f = fixture({
      a: { title: 'Orbit Season 1 Part 1', links: [['b', 'SEQUEL']] },
      b: { title: 'Orbit Part 2', links: [['a', 'PREQUEL'], ['c', 'SEQUEL']] },
      c: { title: 'Orbit 2nd Season', links: [['b', 'PREQUEL']] },
    });
    expect((await f.resolve('b')).map((e) => e.season)).toEqual([1, null, 2]);
    expect(seasonFromTitles(['Orbit', 'Orbit Season 2'])).toBe(2);
    expect(seasonFromTitles(['Orbit Season 2', 'Orbit Season 3'])).toBeNull();
  });

  it('skips movies and OVAs in the season count and separates side stories', async () => {
    const f = fixture({
      a: { title: 'Sky', links: [['m', 'SEQUEL'], ['short', 'SPIN_OFF']] },
      m: { title: 'Sky Film', format: 'MOVIE', links: [['a', 'PREQUEL'], ['o', 'SEQUEL']] },
      o: { title: 'Sky OVA', format: 'OVA', links: [['m', 'PREQUEL'], ['b', 'SEQUEL']] },
      b: { title: 'Sky: Return', links: [['o', 'PREQUEL']] },
      short: { title: 'Sky Mini', format: 'TV_SHORT', links: [['a', 'PARENT']] },
    });
    const entries = await f.resolve('b');
    expect(entries.filter((e) => e.group === 'season').map((e) => [e.id, e.season])).toEqual([['a', null], ['b', null]]);
    expect(entries.find((e) => e.id === 'm')?.group).toBe('movie');
    expect(entries.find((e) => e.id === 'o')?.group).toBe('ova');
    expect(entries.find((e) => e.id === 'short')?.group).toBe('short');
    expect(seasonSelectOptions(entries).find((e) => e.value === 'm')?.group).toBe('Movies');
    expect(seasonEntryLabel(entries.find((e) => e.id === 'b')!)).toBe('Sky: Return');
  });

  it('leaves branches, missing data, and conflicting anchors unnumbered', async () => {
    const branch = fixture({
      a: { title: 'A', links: [['b', 'SEQUEL'], ['c', 'SEQUEL']] },
      b: { title: 'B', links: [['a', 'PREQUEL']] },
      c: { title: 'C', links: [['a', 'PREQUEL']] },
    });
    expect((await branch.resolve('a')).every((e) => e.season === null)).toBe(true);
    const conflict = fixture({
      a: { title: 'A Season 1', links: [['b', 'SEQUEL']] },
      b: { title: 'B Season 4', links: [['a', 'PREQUEL']] },
    });
    expect((await conflict.resolve('a')).map((e) => e.season)).toEqual([1, 4]);
    const missing = fixture({ a: { title: 'A', links: [['b', 'PREQUEL']] }, b: { title: 'B', links: [] } });
    missing.fetch.mockRejectedValueOnce(new Error('offline'));
    expect((await missing.resolve('a')).every((e) => e.season === null)).toBe(true);
  });

  it('does not group spin-offs by title or assign them season numbers', async () => {
    const f = fixture({
      a: { title: 'Star', links: [['mini', 'SIDE_STORY']] },
      mini: { title: 'Star Mini', format: 'TV_SHORT', links: [['a', 'PARENT']] },
    });
    const entries = await f.resolve('a');
    expect(entries.find((e) => e.id === 'mini')).toMatchObject({ group: 'short', season: null });
    expect((await f.resolve('mini')).find((e) => e.id === 'mini')?.season).toBeNull();
  });
});
