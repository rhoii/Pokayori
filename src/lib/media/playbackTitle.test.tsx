import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { playbackTitle } from './playbackTitle';
import { usePlaybackTitle } from './usePlaybackTitle';

describe('playback titles', () => {
  it('formats each media type', () => {
    expect(playbackTitle('Game of Thrones', 'tv', 5, 6)).toBe('Game of Thrones · S06E05 · Pokayori');
    expect(playbackTitle('ONE PIECE', 'anime', 4)).toBe('ONE PIECE · Episode 4 · Pokayori');
    expect(playbackTitle('Inception')).toBe('Inception · Pokayori');
    expect(playbackTitle('Berserk', 'chapter', 12)).toBe('Berserk · Chapter 12 · Pokayori');
  });
  it('updates on navigation and restores the previous page title on exit', () => {
    document.title = 'Story details';
    const { rerender, unmount } = renderHook(({ episode }) =>
      usePlaybackTitle(playbackTitle('Series', 'tv', episode, 2)), { initialProps: { episode: 1 } });
    expect(document.title).toBe('Series · S02E01 · Pokayori');
    rerender({ episode: 2 });
    expect(document.title).toBe('Series · S02E02 · Pokayori');
    unmount();
    expect(document.title).toBe('Story details');
  });
});
