import { getMangaRegistry } from '@/lib/manga/registry';
import { MangaProviderError, type MangaProviderId } from '@/lib/manga/types';

function parseOptionalInt(raw: string | null): number | null {
  if (!raw) return null;
  const n = Number.parseInt(raw, 10);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const title = params.get('title')?.trim();
  const alternative = params.get('alternative')?.trim().slice(0, 200);
  const alternativesRaw = params.get('alternatives')?.trim();
  const chapter = params.get('chapter')?.trim();
  const offset = Number(params.get('offset') ?? '0');
  const providerParam = (params.get('provider')?.trim() || 'mangakatana') as MangaProviderId;
  const mediaTypeParam = params.get('mediaType')?.trim();
  const originalLanguage = params.get('originalLanguage')?.trim() || null;
  const year = parseOptionalInt(params.get('year'));
  const author = params.get('author')?.trim().slice(0, 120) || null;
  const anilistId = parseOptionalInt(params.get('anilistId'));
  const malId = parseOptionalInt(params.get('malId'));

  const invalid = (message = 'Invalid request') =>
    Response.json({ error: message, code: 'INVALID_REQUEST' }, { status: 400 });

  const registry = getMangaRegistry();

  if (params.get('providers') === '1') {
    return Response.json(
      { providers: registry.listProviders() },
      { headers: { 'Cache-Control': 'private, max-age=60' } }
    );
  }

  try {
    if (chapter) {
      const bypassCache = params.get('refresh') === '1';
      const resolved = await registry.resolveChapterPages(chapter, providerParam, req.signal, {
        bypassCache,
      });
      return Response.json(
        {
          pages: resolved.pages,
          dataSaverPages: resolved.dataSaverPages,
          pageCount: resolved.pageCount,
          expiresAt: resolved.expiresAt,
          provider: resolved.provider,
        },
        { headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    if (!title || title.length > 200 || !Number.isInteger(offset) || offset < 0 || offset > 9900) {
      return invalid();
    }

    const extraAlts = alternativesRaw
      ? alternativesRaw
          .split('|')
          .map((s) => s.trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 5)
      : [];

    const alternativeTitles = [
      ...new Set([alternative, ...extraAlts].filter((t): t is string => Boolean(t))),
    ];

    const mediaType =
      mediaTypeParam === 'manhwa' || mediaTypeParam === 'manga' || mediaTypeParam === 'manhua'
        ? mediaTypeParam
        : undefined;

    const language = params.get('language')?.trim().slice(0, 10) || 'en';

    const timings: string[] = [];
    const feed = await registry.resolveSeriesChapters(
      {
        title,
        alternativeTitles,
        mediaType,
        originalLanguage,
        year,
        author,
        anilistId,
        malId,
      },
      {
        providerId: providerParam,
        language,
        offset,
        limit: 100,
        onTiming: (name, ms) => timings.push(name + ';dur=' + ms.toFixed(1)),
      },
      req.signal
    );

    const list = feed.chapters.map((ch) => ({
      id: ch.id,
      chapter: ch.chapter,
      chapterNumber: ch.chapterNumber,
      volume: ch.volume,
      title: ch.title,
      language: ch.language,
      publishAt: ch.publishAt,
      scanlationGroup: ch.scanlationGroup,
      scanlationGroupUrl: ch.scanlationGroupUrl,
      pageCount: ch.pageCount,
      externalUrl: ch.externalUrl,
      label: ch.label,
      ...(ch.alternatives?.length ? { alternatives: ch.alternatives } : {}),
    }));

    return Response.json(
      {
        provider: feed.provider,
        availableProviders: registry.listProviders(true),
        series: feed.series
          ? {
              id: feed.series.seriesId,
              title: feed.series.title,
              originalLanguage: feed.series.originalLanguage,
              year: feed.series.year,
              status: feed.series.status,
            }
          : null,
        list,
        total: feed.total,
        more: feed.more,
      },
      { headers: { 'Cache-Control': 'private, no-store', 'Server-Timing': timings.join(', ') } }
    );
  } catch (err) {
    if (err instanceof MangaProviderError) {
      return Response.json(
        {
          error: err.message,
          code: err.code,
          ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}),
        },
        {
          status: err.status,
          headers: {
            'Cache-Control': 'private, no-store',
            ...(err.retryAfterSeconds ? { 'Retry-After': String(err.retryAfterSeconds) } : {}),
          },
        }
      );
    }
    return Response.json(
      { error: 'Chapter source unavailable. Please try again.', code: 'UPSTREAM_ERROR' },
      { status: 502, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
}
