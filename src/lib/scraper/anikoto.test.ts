import { afterEach, expect, it, vi } from 'vitest';
import { extractAnikotoCandidates, resolveAnikoto } from './anikoto';

afterEach(() => {
  vi.unstubAllGlobals();
});

it('extracts deduplicated Anikoto watch slugs and titles', () => {
  const html = `
    <a href="/watch/frieren-beyond-journey-s-end-c6fbj" title="Frieren: Beyond Journey's End">Frieren</a>
    <a href="/watch/frieren-beyond-journey-s-end-c6fbj">Duplicate</a>
    <a href="/watch/frieren-beyond-journey-s-end-season-2-cp7ym" title="Frieren Season 2">Frieren Season 2</a>
  `;
  expect(extractAnikotoCandidates(html)).toEqual([
    { slug: 'frieren-beyond-journey-s-end-c6fbj', title: "Frieren: Beyond Journey's End" },
    { slug: 'frieren-beyond-journey-s-end-season-2-cp7ym', title: 'Frieren Season 2' },
  ]);
});

it('resolves MegaPlay sub and dub embeds via Anikoto', async () => {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('anikoto.ddns.me/api/search')) {
      return Response.json({
        ok: true,
        data: { results: [{ slug: 'solo-leveling-abc12', title: 'Solo Leveling' }] },
      });
    }
    if (url.includes('anikoto.ddns.me/api/anime/')) {
      return Response.json({
        ok: true,
        data: {
          episodes: {
            episodes: [
              { number: '1', id: '88881', dataMal: '52299' },
              { number: '2', id: '88882', dataMal: '52299' },
            ],
          },
        },
      });
    }
    return new Response('', { status: 404 });
  });
  vi.stubGlobal('fetch', fetchMock);

  const result = await resolveAnikoto('Solo Leveling', 2, undefined, 52299);
  expect(result).toEqual({
    title: 'Solo Leveling',
    provider: 'Anikoto',
    link: 'https://anikototv.to/watch/solo-leveling-abc12/ep-2',
    totalEpisodes: 2,
    options: [
      { url: 'https://megaplay.buzz/stream/mal/52299/2/sub', label: 'Subbed · Gintoki' },
      { url: 'https://megaplay.buzz/stream/mal/52299/2/dub', label: 'Dubbed · Gintoki' },
      { url: 'https://megavid.buzz/mal/52299/2/sub?autoplay=false', label: 'Subbed · Kagura' },
      { url: 'https://megavid.buzz/mal/52299/2/dub?autoplay=false', label: 'Dubbed · Kagura' },
    ],
  });
});
