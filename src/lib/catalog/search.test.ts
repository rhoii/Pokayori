import { describe, expect, it } from 'vitest';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import { catalogSearch } from './search';

const anime = (title: string) => ({ ...CURATED_STORIES[0], title, nativeTitle: null, synopsis: '' });

describe('catalog title ranking', () => {
  it('infers initials from unfamiliar titles and alternate names', () => {
    const title = anime('Lanterns Beyond Winter');
    const search = catalogSearch('l.b.w.', [title]);
    expect(search.providerQuery).toBe('lanterns beyond winter');
    expect(search.score(title)).toBeGreaterThan(0);
    expect(search.score({ ...anime('Other'), alternativeTitles: [title.title] })).toBeGreaterThan(0);
  });

  it('corrects transpositions and ranks whole titles above spinoffs', () => {
    const search = catalogSearch('game of thronse', []);
    expect(search.providerQuery).toBe('game of thrones');
    expect(search.score(anime('Game of Thrones'))).toBeGreaterThan(search.score(anime('Game of Thrones Podcast')));
    expect(catalogSearch('jujtsu kaisen', []).providerQuery).toBe('jujutsu kaisen');
    expect(catalogSearch('frieern', []).score(anime('Frieren: Beyond Journey'))).toBeGreaterThan(0);
    expect(catalogSearch('frieern', []).score(anime('Friends'))).toBe(0);
  });

  it.each(['aot s2', 'attack on titan season 2', 'a.o.t. 2nd season'])('ranks the requested season first for %s', query => {
    const search = catalogSearch(query, []);
    expect(search.score(anime('Attack on Titan Season 2'))).toBeGreaterThan(search.score(anime('Attack on Titan')));
    expect(search.score(anime('Attack on Titan 3rd Season'))).toBe(0);
  });

  it('handles combined seasons and parts, roman numerals and unrelated numbers', () => {
    const search = catalogSearch('example s3 pt 2', []);
    expect(search.score(anime('Example 3rd Season Part II'))).toBeGreaterThan(search.score(anime('Example Season 3')));
    expect(search.score(anime('Example Season 3 Part 1'))).toBe(0);
    expect(catalogSearch('room 101', []).score(anime('Room 102'))).toBe(0);
  });
});
