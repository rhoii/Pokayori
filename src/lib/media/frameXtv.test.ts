import { describe, expect, it, vi } from 'vitest';
import { FRAME_XTV_ORIGIN, frameXtvMessage, frameXtvSeek, frameXtvUrl } from './frameXtv';

describe('FrameXTV iframe API', () => {
  const tv = { type: 'tv' as const, id: 1396, season: 2, episode: 3 };
  const player = { postMessage: vi.fn() } as unknown as Window;
  const message = (data: unknown, origin = FRAME_XTV_ORIGIN, source: Window | null = player) =>
    ({ data, origin, source }) as unknown as MessageEvent;

  it('builds exact TMDB URLs and restores only real saved times', () => {
    const movie = new URL(frameXtvUrl({ type: 'movie', id: 42 }, { autoplay: false }));
    expect(movie.pathname).toBe('/embed/42');
    expect(movie.searchParams.get('color')).toBe('E8A65C');
    expect(movie.searchParams.has('t')).toBe(false);
    expect(movie.searchParams.has('episodeSelector')).toBe(false);
    const series = new URL(frameXtvUrl(tv, { autoplay: true, startAt: 42.9, muted: true }));
    expect(series.pathname).toBe('/embed/1396/2/3');
    expect(Object.fromEntries(series.searchParams)).toMatchObject({ controls: '1', progress: '1',
      episodeSelector: '1', nextEpisode: '1', skipIntro: '1', autoplay: '1', muted: '1', t: '42' });
  });

  it('rejects spoofed, malformed, stale and unrelated events', () => {
    const data = { event: 'frameXTV:progress', mediaType: 'tv', id: 1396, season: 2, episode: 3, currentTime: 42, duration: 100 };
    expect(frameXtvMessage(message(data, 'https://evil.example'), player, tv)).toBeNull();
    expect(frameXtvMessage(message(data, FRAME_XTV_ORIGIN, null), player, tv)).toBeNull();
    for (const patch of [{ id: 1 }, { episode: 2 }, { currentTime: NaN }, { event: 'other' }]) {
      expect(frameXtvMessage(message({ ...data, ...patch }), player, tv)).toBeNull();
    }
    expect(frameXtvMessage(message(data), player, tv)).toEqual({ kind: 'progress', time: 42, duration: 100 });
    expect(frameXtvMessage(message({ event: 'frameXTV:episodechange', season: 3, episode: 1 }), player, tv))
      .toEqual({ kind: 'episodechange', season: 3, episode: 1 });
  });

  it('sends signed seek offsets only to the documented origin', () => {
    frameXtvSeek(player, -5);
    frameXtvSeek(player, 15);
    expect(player.postMessage).toHaveBeenCalledWith({ action: 'seekBy', seconds: -5 }, FRAME_XTV_ORIGIN);
    expect(player.postMessage).toHaveBeenCalledWith({ action: 'seekBy', seconds: 15 }, FRAME_XTV_ORIGIN);
    expect(frameXtvSeek(null, 5)).toBe(false);
  });
});
