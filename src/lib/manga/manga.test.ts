import { afterEach, describe, expect, it, vi } from 'vitest';
import { selectBestSeriesMatch, scoreSeriesCandidate } from './matcher';
import { sortAndFormatChapters } from './chapters';
import { MangaDexProvider } from './providers/mangadex';
import { AtsumaruProvider } from './providers/atsumaru';
import { KomgaProvider } from './providers/komga';
import { MangaKatanaProvider, extractMangaKatanaPageUrls } from './providers/mangakatana';
import { getMangaRegistry } from './registry';
import { createDeduplicatedRefresher, selectNextPagesToLoad } from './imageQueue';
import { MangaProviderError, type NormalizedChapter, type NormalizedMangaSeries } from './types';

function makeSeries(overrides: Partial<NormalizedMangaSeries>): NormalizedMangaSeries {
  return {
    providerId: 'mangadex',
    seriesId: 'series-1',
    title: 'Sample Series',
    alternativeTitles: [],
    originalLanguage: 'ja',
    coverImage: null,
    description: null,
    status: 'ongoing',
    year: 2020,
    authors: [],
    artists: [],
    externalIds: {},
    ...overrides,
  };
}

describe('Manga & Manhwa Series Matcher', () => {
  it('prefers confirmed AniList cross-ID over newer spin-off with similar title', () => {
    const spinoff = makeSeries({
      seriesId: 'spinoff-2026',
      title: 'Frieren: A Peaceful Lifestyle',
      year: 2026,
      externalIds: { anilist: 220518 },
    });
    const main = makeSeries({
      seriesId: 'main-2020',
      title: 'Sousou no Frieren',
      alternativeTitles: ["Frieren: Beyond Journey's End"],
      year: 2020,
      externalIds: { anilist: 118586 },
    });

    const match = selectBestSeriesMatch([spinoff, main], {
      title: "Frieren: Beyond Journey's End",
      mediaType: 'manga',
      year: 2020,
      anilistId: 118586,
    });
    expect(match?.seriesId).toBe('main-2020');
  });

  it('separates Korean manhwa from Japanese manga using originalLanguage', () => {
    const jp = makeSeries({
      seriesId: 'jp-edition',
      title: 'Solo Leveling',
      originalLanguage: 'ja',
      year: 2021,
    });
    const kr = makeSeries({
      seriesId: 'kr-original',
      title: 'Na Honjaman Level-Up',
      alternativeTitles: ['Solo Leveling'],
      originalLanguage: 'ko',
      year: 2018,
    });

    const match = selectBestSeriesMatch([jp, kr], {
      title: 'Solo Leveling',
      mediaType: 'manhwa',
      originalLanguage: 'ko',
      year: 2018,
    });
    expect(match?.seriesId).toBe('kr-original');
  });

  it('penalizes anthology/spin-off titles and rejects unrelated matches', () => {
    const anthology = makeSeries({
      seriesId: 'anthology',
      title: 'Vagabond Official Anthology',
      year: 2010,
    });
    const original = makeSeries({
      seriesId: 'original',
      title: 'Vagabond',
      year: 1999,
      authors: ['Takehiko Inoue'],
    });

    expect(
      scoreSeriesCandidate(original, { title: 'Vagabond', mediaType: 'manga', year: 1999, author: 'Takehiko Inoue' })
    ).toBeGreaterThan(
      scoreSeriesCandidate(anthology, { title: 'Vagabond', mediaType: 'manga', year: 1999, author: 'Takehiko Inoue' })
    );

    const unrelated = selectBestSeriesMatch([makeSeries({ title: 'Completely Unrelated Cooking Story' })], {
      title: 'Omniscient Reader',
      mediaType: 'manhwa',
    });
    expect(unrelated).toBeNull();
  });
});

describe('Chapter Ordering & Multi-Group Formatting', () => {
  it('orders decimal chapters accurately, annotates duplicate groups, and prefers native over external', () => {
    const raw: NormalizedChapter[] = [
      {
        id: 'c-11',
        providerId: 'mangadex',
        seriesId: 's1',
        chapter: '11',
        chapterNumber: 11,
        title: 'Eleven',
        volume: '2',
        language: 'en',
        scanlationGroup: 'Group A',
        scanlationGroupUrl: null,
        pageCount: 20,
        publishAt: '2024-01-03T00:00:00Z',
        externalUrl: null,
        label: '',
      },
      {
        id: 'c-10-5',
        providerId: 'mangadex',
        seriesId: 's1',
        chapter: '10.5',
        chapterNumber: 10.5,
        title: 'Bonus',
        volume: '2',
        language: 'en',
        scanlationGroup: 'Group A',
        scanlationGroupUrl: null,
        pageCount: 8,
        publishAt: '2024-01-02T00:00:00Z',
        externalUrl: null,
        label: '',
      },
      {
        id: 'c-10-ext',
        providerId: 'mangadex',
        seriesId: 's1',
        chapter: '10',
        chapterNumber: 10,
        title: 'Ten',
        volume: '2',
        language: 'en',
        scanlationGroup: 'Official',
        scanlationGroupUrl: null,
        pageCount: 0,
        publishAt: '2024-01-01T00:00:00Z',
        externalUrl: 'https://mangaplus.shueisha.co.jp/viewer/1',
        label: '',
      },
      {
        id: 'c-10-native',
        providerId: 'mangadex',
        seriesId: 's1',
        chapter: '10',
        chapterNumber: 10,
        title: 'Ten',
        volume: '2',
        language: 'en',
        scanlationGroup: 'Group B',
        scanlationGroupUrl: null,
        pageCount: 22,
        publishAt: '2024-01-01T12:00:00Z',
        externalUrl: null,
        label: '',
      },
      {
        id: 'c-special',
        providerId: 'mangadex',
        seriesId: 's1',
        chapter: null,
        chapterNumber: null,
        title: 'Epilogue',
        volume: null,
        language: 'en',
        scanlationGroup: 'Group A',
        scanlationGroupUrl: null,
        pageCount: 12,
        publishAt: '2024-01-05T00:00:00Z',
        externalUrl: null,
        label: '',
      },
    ];

    const sorted = sortAndFormatChapters(raw);
    expect(sorted.map((c) => c.id)).toEqual(['c-10-native', 'c-10-5', 'c-11', 'c-special']);
    expect(sorted[0].alternatives).toHaveLength(1);
    expect(sorted[0].alternatives?.[0].id).toBe('c-10-ext');
    expect(sorted[0].alternatives?.[0].label).toContain('[Official]');
    expect(sorted[0].alternatives?.[0].label).toContain('(Official)');
    // Non-duplicate chapter 10.5 does not clutter with brackets
    expect(sorted[1].label).toBe('Vol. 2 · Ch. 10.5 · Bonus');
  });
});

describe('MangaDexProvider (Tsukuyo) Reliability & Security', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects non-UUID chapter IDs before making network calls', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const provider = new MangaDexProvider();
    await expect(provider.getChapterPages('not-a-uuid')).rejects.toMatchObject({
      code: 'INVALID_REQUEST',
      status: 400,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('handles HTTP 429 rate limits with Retry-After cooldown', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ errors: [{ status: 429 }] }), {
        status: 429,
        headers: { 'Retry-After': '10' },
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    const provider = new MangaDexProvider();
    const validId = '70e19222-f160-4fae-a8f3-ecf1b769ec9c';

    await expect(provider.getChapterPages(validId)).rejects.toMatchObject({
      code: 'RATE_LIMITED',
      status: 429,
      retryAfterSeconds: 10,
    });

    // Immediate subsequent call is short-circuited by cooldown without hitting upstream
    await expect(provider.getChapterPages(validId)).rejects.toBeInstanceOf(MangaProviderError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('validates At-Home hostnames and never permanently caches temporary image URLs', async () => {
    const validId = '70e19222-f160-4fae-a8f3-ecf1b769ec9c';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          baseUrl: 'https://evil.example.com',
          chapter: { hash: 'abc', data: ['1.jpg'], dataSaver: ['1.jpg'] },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          baseUrl: 'https://node1.mangadex.network',
          chapter: { hash: 'hash1', data: ['p1.jpg', 'p2.jpg'], dataSaver: ['s1.jpg', 's2.jpg'] },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          baseUrl: 'https://node2.mangadex.network',
          chapter: { hash: 'hash1', data: ['p1.jpg', 'p2.jpg'], dataSaver: ['s1.jpg', 's2.jpg'] },
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const provider = new MangaDexProvider();
    // 1. Rejects non-MangaDex host
    await expect(provider.getChapterPages(validId)).rejects.toMatchObject({
      code: 'UPSTREAM_ERROR',
    });

    // 2. Returns fresh At-Home URLs on each call (never permanently cached)
    const first = await provider.getChapterPages(validId);
    const second = await provider.getChapterPages(validId);
    expect(first.pages[0]).toBe('https://node1.mangadex.network/data/hash1/p1.jpg');
    expect(second.pages[0]).toBe('https://node2.mangadex.network/data/hash1/p1.jpg');
    expect(first.dataSaverPages[0]).toBe('https://node1.mangadex.network/data-saver/hash1/s1.jpg');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe('Bounded Image Concurrency Queue & Deduplicated Manifest Refresh', () => {
  it('caps simultaneous loads at maxConcurrent and prioritizes visible + upcoming pages', () => {
    const picked = selectNextPagesToLoad({
      totalPages: 56,
      currentPageIndex: 44, // Page 45
      entries: {
        44: { status: 'loading', attempt: 1, src: 'u44', errorReason: null, startedAt: 0 },
      },
      requestedIndices: new Set([0, 1, 2, 44, 45, 46, 47, 50]),
      maxConcurrent: 4,
      lookahead: 4,
    });
    // 1 slot already loading -> only 3 more picked, prioritizing pages 46, 47, 48 before distant pages
    expect(picked).toEqual([45, 46, 47]);
  });

  it('deduplicates concurrent manifest refreshes into a single upstream request', async () => {
    const fn = vi.fn(async () => ({ pages: ['https://node.mangadex.network/data/h/1.png'] }));
    const refresh = createDeduplicatedRefresher(fn, 5000);
    const [a, b, c] = await Promise.all([refresh(), refresh(), refresh()]);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(a).toEqual(b);
    expect(b).toEqual(c);
  });
});

describe('KomgaProvider (Otose) Opt-In Self-Hosted Adapter', () => {
  afterEach(() => {
    delete process.env.KOMGA_URL;
    delete process.env.KOMGA_API_KEY;
    vi.unstubAllGlobals();
  });

  it('stays disabled by default when KOMGA_URL and KOMGA_API_KEY are unset', () => {
    const komga = new KomgaProvider();
    expect(komga.info.enabled).toBe(false);
    expect(komga.info.displayName).toBe('Otose');
  });

  it('resolves series, books, and ordered proxied page URLs when configured', async () => {
    process.env.KOMGA_URL = 'http://127.0.0.1:25600';
    process.env.KOMGA_API_KEY = 'test-komga-key';
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          content: [
            {
              id: 'ser-1',
              name: 'Vagabond',
              metadata: { title: 'Vagabond', language: 'ja', status: 'ONGOING' },
              booksMetadata: { authors: [{ name: 'Takehiko Inoue', role: 'writer' }], releaseDate: '1999-01-01' },
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          totalElements: 1,
          content: [
            {
              id: 'book-1',
              seriesId: 'ser-1',
              name: 'Chapter 1',
              number: 1,
              media: { pagesCount: 2 },
              metadata: { title: 'Shinmen Takezo', number: '1' },
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        Response.json([
          { number: 2, fileName: '02.jpg', mediaType: 'image/jpeg' },
          { number: 1, fileName: '01.jpg', mediaType: 'image/jpeg' },
        ])
      );
    vi.stubGlobal('fetch', fetchMock);

    const komga = new KomgaProvider();
    expect(komga.info.enabled).toBe(true);
    const matched = await komga.matchSeries({ title: 'Vagabond', mediaType: 'manga', year: 1999 });
    expect(matched?.seriesId).toBe('ser-1');
    const feed = await komga.getChapters(matched!, {});
    expect(feed.chapters).toHaveLength(1);
    const pages = await komga.getChapterPages(feed.chapters[0].id);
    expect(pages.pages).toEqual([
      '/api/chapters/komga-page?bookId=book-1&page=1',
      '/api/chapters/komga-page?bookId=book-1&page=2',
    ]);
  });
});

describe('AtsumaruProvider (Tama) Adapter', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('rejects malformed chapter IDs before making network calls', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const tama = new AtsumaruProvider();
    await expect(tama.getChapterPages('invalid-no-colon')).rejects.toMatchObject({
      code: 'INVALID_REQUEST',
      status: 400,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('matches Comic series, sorts chapters numerically including decimals, and resolves ordered CDN pages', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({
          hits: [
            {
              document: {
                id: 'aKXN8',
                title: "JoJo's Bizarre Adventure: Part 7–Steel Ball Run",
                type: 'Manga',
                medium: 'Comic',
                year: 2004,
                authors: ['Hirohiko Araki'],
              },
            },
          ],
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          chapters: [
            { id: 'ch2', number: 2, title: '# 2', pageCount: 25 },
            { id: 'ch1_5', number: 1.5, title: 'Special Side', pageCount: 10 },
            { id: 'ch1', number: 1, title: '# 1', pageCount: 50 },
          ],
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          mangaPage: {
            scanlators: [{ id: 'sc1', name: 'Hi Wa Mata Noboru' }],
          },
        })
      )
      .mockResolvedValueOnce(
        Response.json({
          readChapter: {
            pages: [
              { number: 2, image: '/static/pages/aKXN8/ch1/1.webp' },
              { number: 1, image: '/static/pages/aKXN8/ch1/0.webp' },
            ],
          },
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const tama = new AtsumaruProvider();
    const matched = await tama.matchSeries({
      title: "JoJo's Bizarre Adventure: Part 7–Steel Ball Run",
      mediaType: 'manga',
      year: 2004,
    });
    expect(matched?.seriesId).toBe('aKXN8');

    const feed = await tama.getChapters(matched!, {});
    expect(feed.chapters.map((c) => c.chapter)).toEqual(['1', '1.5', '2']);
    expect(feed.chapters[0].scanlationGroup).toBe('Hi Wa Mata Noboru');

    const pages = await tama.getChapterPages(feed.chapters[0].id);
    expect(pages.pages).toEqual([
      'https://cdn.atsu.moe/static/pages/aKXN8/ch1/0.webp',
      'https://cdn.atsu.moe/static/pages/aKXN8/ch1/1.webp',
    ]);
  });
});

describe('MangaKatanaProvider (Kagura) Adapter', () => {
  afterEach(() => {
    delete process.env.MANGAKATANA_ENABLED;
    vi.unstubAllGlobals();
  });

  it('extracts full thzq array even when an earlier ytaw stub exists', () => {
    const html = `
      <script>var ytaw = ['https://i1.mangakatana.com/token/stub/0.jpg',];</script>
      <script>var thzq = ['https://i1.mangakatana.com/token/full/0.jpg','https://i5.mangakatana.com/token/full/1.jpg','https://i6.mangakatana.com/token/full/2.jpg'];</script>
    `;
    expect(extractMangaKatanaPageUrls(html)).toEqual([
      'https://i1.mangakatana.com/token/full/0.jpg',
      'https://i5.mangakatana.com/token/full/1.jpg',
      'https://i6.mangakatana.com/token/full/2.jpg',
    ]);
  });

  it('is enabled by default, can be disabled via MANGAKATANA_ENABLED=false, and resolves series, chapters, and pages', async () => {
    const kagura = new MangaKatanaProvider();
    expect(kagura.info.enabled).toBe(true);
    expect(kagura.info.displayName).toBe('Kagura');

    process.env.MANGAKATANA_ENABLED = 'false';
    expect(kagura.info.enabled).toBe(false);
    await expect(getMangaRegistry().resolveChapterPages('any', 'mangakatana')).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });

    delete process.env.MANGAKATANA_ENABLED;
    expect(kagura.info.enabled).toBe(true);

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          `<div id="book_list"><div class="item"><h3 class="title"><a href="https://mangakatana.com/manga/frieren.24578">Frieren: Beyond Journey's End</a></h3></div></div>`
        )
      )
      .mockResolvedValueOnce(
        new Response(
          `<table><tr><td class="chapter"><a href="https://mangakatana.com/manga/frieren.24578/c1.5">Chapter 1.5: Side</a></td></tr><tr><td class="chapter"><a href="https://mangakatana.com/manga/frieren.24578/c1">Chapter 1: Departure</a></td></tr></table>`
        )
      )
      .mockResolvedValueOnce(
        new Response(
          `<script>var ytaw=['https://i1.mangakatana.com/a/0.jpg'];</script><script>var thzq=['https://i1.mangakatana.com/a/0.jpg','https://i5.mangakatana.com/a/1.jpg'];</script>`
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    const series = await kagura.matchSeries({ title: "Frieren: Beyond Journey's End", mediaType: 'manga' });
    expect(series?.seriesId).toBe('frieren.24578');
    const feed = await kagura.getChapters(series!, {});
    expect(feed.chapters.map((c) => c.chapter)).toEqual(['1', '1.5']);
    const pages = await kagura.getChapterPages(feed.chapters[0].id);
    expect(pages.pages).toEqual([
      'https://i1.mangakatana.com/a/0.jpg',
      'https://i5.mangakatana.com/a/1.jpg',
    ]);
  });

  it('penalizes Another Story spin-offs and retries empty-body rate-limit responses', async () => {
    process.env.MANGAKATANA_ENABLED = 'true';
    const kagura = new MangaKatanaProvider();
    const fetchMock = vi
      .fn()
      // 1st search returns 200 empty body (rate-limit) -> retries -> returns spin-off
      .mockResolvedValueOnce(new Response(''))
      .mockResolvedValueOnce(
        new Response(
          `<div id="book_list"><div class="item"><h3 class="title"><a href="https://mangakatana.com/manga/frieren-another-story.27976">Frieren: Beyond Journey's End: Another Story</a></h3></div></div>`
        )
      )
      // 2nd search (alternative title) returns main series
      .mockResolvedValueOnce(
        new Response(
          `<link rel="canonical" href="https://mangakatana.com/manga/sousou-no-frieren.24578"><h1 class="heading">Sousou no Frieren</h1><div class="alt_name">Frieren: Beyond Journey's End</div>`
        )
      );
    vi.stubGlobal('fetch', fetchMock);

    const matched = await kagura.matchSeries({
      title: "Frieren: Beyond Journey's End",
      alternativeTitles: ['Sousou no Frieren'],
      mediaType: 'manga',
    });
    expect(matched?.seriesId).toBe('sousou-no-frieren.24578');
  });
});
