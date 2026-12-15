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
});
