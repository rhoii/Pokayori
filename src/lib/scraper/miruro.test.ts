import { describe, expect, it, vi, afterEach } from 'vitest';
import { resolveMiruro } from './miruro';

describe('Miruro API resolver', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('resolves HLS streams, subtitles, and skip timestamps from Miruro API', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation((url: string) => {
        if (url.endsWith('/episodes/154587')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                providers: {
                  bee: {
                    episodes: {
                      sub: [{ id: 'watch/bee/154587/sub/anikoto-1', number: 1 }],
                      dub: [{ id: 'watch/bee/154587/dub/anikoto-1', number: 1 }],
                    },
                  },
                },
              }),
              { status: 200 }
            )
          );
        }
        if (url.endsWith('/watch/bee/154587/sub/anikoto-1')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                streams: [
                  {
                    url: 'https://cdn.example/sub/master.m3u8',
                    type: 'hls',
                    server: 'Vidstream-2',
                    referer: 'https://megaplay.buzz/',
                  },
                ],
                subtitles: [
                  { file: 'https://subs.example/ara.vtt', label: 'Arabic' },
                  { file: 'https://subs.example/eng.vtt', label: 'English' },
                ],
                intro: { start: 0, end: 89 },
                outro: { start: 1300, end: 1420 },
              }),
              { status: 200 }
            )
          );
        }
        if (url.endsWith('/watch/bee/154587/dub/anikoto-1')) {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                streams: [
                  {
                    url: 'https://cdn.example/dub/master.m3u8',
                    type: 'hls',
                    server: 'Vidstream-2',
                    referer: 'https://megaplay.buzz/',
                  },
                ],
                subtitles: [],
                intro: { start: 0, end: 89 },
                outro: null,
              }),
              { status: 200 }
            )
          );
        }
        return Promise.resolve(new Response(null, { status: 404 }));
      })
    );

    const res = await resolveMiruro('Frieren', 1, 154587);
    expect(res).not.toBeNull();
    expect(res?.provider).toBe('Miruro');
    expect(res?.totalEpisodes).toBe(1);
    expect(res?.options[0]).toMatchObject({
      label: 'Subbed · Vidstream-2',
      hls: true,
      intro: { start: 0, end: 89 },
      outro: { start: 1300, end: 1420 },
    });
    expect(res?.options[0]?.tracks?.[0]?.label).toBe('English');
    expect(res?.options[1]?.label).toBe('Dubbed · Vidstream-2');
  });

  it('keeps stream-specific subtitle URLs attached to their own Miruro server option', async () => {
    const animeId = 199991;
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.endsWith(`/episodes/${animeId}`)) {
        return Promise.resolve(new Response(JSON.stringify({ providers: { hop: {
          episodes: { sub: [{ id: `watch/hop/${animeId}/sub`, number: 1 }] },
        } } }), { status: 200 }));
      }
      if (url.endsWith(`/watch/hop/${animeId}/sub`)) {
        return Promise.resolve(new Response(JSON.stringify({
          streams: [
            { url: 'https://icarus-cdn.example/icarus.m3u8', type: 'hls', server: 'icarus-1-1', subtitles: [
              { file: 'https://subs.example/icarus-en.vtt', label: 'English' },
            ] },
            { url: 'https://cf-cdn.example/cf.m3u8', type: 'hls', server: 'cf01', subtitles: [
              { file: 'https://subs.example/cf-en.vtt', label: 'English' },
            ] },
            { url: 'https://vault-cdn.example/vault.m3u8', type: 'hls', server: 'vault-6-direct-1', referer: 'https://vault-player.example/watch', subtitles: [
              { file: 'https://subs.example/vault-en.vtt', label: 'English' },
            ] },
          ],
          // Deliberately different: a stream's own metadata must win.
          subtitles: [{ file: 'https://subs.example/watch-default.vtt', label: 'English' }],
        }), { status: 200 }));
      }
      return Promise.resolve(new Response(null, { status: 404 }));
    }));

    const result = await resolveMiruro('Test anime', 1, animeId);
    expect(result?.options.map((option) => option.tracks?.[0]?.src)).toEqual([
      expect.stringContaining(encodeURIComponent('icarus-en.vtt')),
      expect.stringContaining(encodeURIComponent('cf-en.vtt')),
      expect.stringContaining(encodeURIComponent('vault-en.vtt')),
    ]);
    expect(result?.options[0]?.tracks?.[0]?.src).not.toContain('vault-en.vtt');
    expect(result?.options[1]?.tracks?.[0]?.src).not.toContain('vault-en.vtt');
    expect(result?.options[0]?.url).not.toContain('ref=');
    expect(result?.options[0]?.tracks?.[0]?.src).toContain('ref=https%3A%2F%2Ficarus-cdn.example%2F');
    expect(result?.options[1]?.url).not.toContain('ref=');
    expect(result?.options[1]?.tracks?.[0]?.src).toContain('ref=https%3A%2F%2Fcf-cdn.example%2F');
    expect(result?.options[2]?.url).toContain('ref=https%3A%2F%2Fvault-player.example%2Fwatch');
  });

  it('treats an explicitly empty stream subtitle list as unavailable instead of borrowing watch-level tracks', async () => {
    const animeId = 199992;
    vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
      if (url.endsWith(`/episodes/${animeId}`)) {
        return Promise.resolve(new Response(JSON.stringify({ providers: { hop: {
          episodes: { sub: [{ id: `watch/hop/${animeId}/sub`, number: 1 }] },
        } } }), { status: 200 }));
      }
      if (url.endsWith(`/watch/hop/${animeId}/sub`)) {
        return Promise.resolve(new Response(JSON.stringify({
          streams: [
            { url: 'https://cdn.example/no-subs.m3u8', type: 'hls', server: 'no-subs', subtitles: [] },
            { url: 'https://cdn.example/shared.m3u8', type: 'hls', server: 'shared' },
          ],
          subtitles: [{ file: 'https://subs.example/shared-en.vtt', label: 'English' }],
        }), { status: 200 }));
      }
      return Promise.resolve(new Response(null, { status: 404 }));
    }));

    const result = await resolveMiruro('Test anime', 1, animeId);
    expect(result?.options[0]?.tracks).toEqual([]);
    expect(result?.options[1]?.tracks?.[0]?.src).toContain('shared-en.vtt');
  });
});
