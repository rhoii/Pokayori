import { describe, expect, it } from 'vitest';
import type { AniListMediaNode } from '@/lib/api/anilist';
import { matchMangaCover } from './mangaCoverMatches';

const node: AniListMediaNode = {
  id: 12, type: 'MANGA', countryOfOrigin: 'KR',
  title: { english: 'Example Story', native: 'Example' },
  coverImage: { extraLarge: 'https://s4.anilist.co/example.jpg' },
};

describe('verified manga cover matching', () => {
  const query = { id: 'source', country: 'KR' as const, titles: ['Example Story'] };
  it('accepts one exact title and matching origin', () => {
    expect(matchMangaCover(query, [node])).toBe('https://s4.anilist.co/example.jpg');
  });
  it('rejects adaptations, other origins, partial titles and ambiguous results', () => {
    expect(matchMangaCover(query, [{ ...node, type: 'ANIME' }])).toBeNull();
    expect(matchMangaCover(query, [{ ...node, countryOfOrigin: 'JP' }])).toBeNull();
    expect(matchMangaCover(query, [{ ...node, title: { english: 'Example Story Season 2' } }])).toBeNull();
    expect(matchMangaCover(query, [node, { ...node, id: 13 }])).toBeNull();
  });
});
