import { describe, expect, it } from 'vitest';
import { stellarMessage, stellarUrl } from './stellar';

describe('Stellar embeds', () => {
  it('builds movie and TV URLs with documented options and omits zero resume', () => {
    const movie = new URL(stellarUrl({ type: 'movie', id: 27205 }, { autoplay: false, startAt: 0 }));
    expect(movie.pathname).toBe('/en/watch/embed/movie/27205');
    expect(Object.fromEntries(movie.searchParams)).toEqual({ theme: 'E8A65C', title: 'false', poster: 'true', autoPlay: 'false' });
    const tv = new URL(stellarUrl({ type: 'tv', id: 1396, season: 0, episode: 2 }, { autoplay: true, startAt: 120 }));
    expect(tv.pathname).toBe('/en/watch/embed/tv/1396-0-2');
    expect(tv.searchParams.get('startAt')).toBe('120');
    expect(tv.searchParams.get('autoPlay')).toBe('true');
    expect(tv.searchParams.get('autoNext')).toBe('false');
  });

  it('accepts only the expected frame and matching identity', () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const player = frame.contentWindow!;
    const identity = { type: 'tv' as const, id: 1396, season: 2, episode: 3 };
    const message = (origin: string, source: Window | null, data: unknown) =>
      new MessageEvent('message', { origin, source, data });
    const payload = { type: 'PLAYER_EVENT', data: { event: 'seeked', tmdbId: 1396,
      mediaType: 'tv', season: 2, episode: 3, currentTime: 42, duration: 100 } };
    expect(stellarMessage(message('https://evil.example', player, payload), player, identity)).toBeNull();
    expect(stellarMessage(message('https://stellar.rip', null, payload), player, identity)).toBeNull();
    expect(stellarMessage(message('https://stellar.rip', player, payload), player, identity))
      .toEqual({ kind: 'progress', name: 'seeked', time: 42, duration: 100 });
    expect(stellarMessage(message('https://stellar.rip', player, { ...payload, data: { ...payload.data, episode: 4 } }), player, identity)).toBeNull();
    frame.remove();
  });

  it('reads documented snapshots for the requested episode only', () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const player = frame.contentWindow!;
    const event = new MessageEvent('message', { origin: 'https://stellar.rip', source: player, data: {
      type: 'MEDIA_DATA', data: { '1396': { id: 1396, type: 'tv', progress: { watched: 90, duration: 100 },
        last_season_watched: 2, last_episode_watched: 4,
        show_progress: { s2e3: { progress: { watched: 42, duration: 100 } } } } },
    } });
    expect(stellarMessage(event, player, { type: 'tv', id: 1396, season: 2, episode: 3 }))
      .toEqual({ kind: 'progress', time: 42, duration: 100 });
    expect(stellarMessage(event, player, { type: 'tv', id: 1396, season: 1, episode: 1 })).toBeNull();
    frame.remove();
  });
});
