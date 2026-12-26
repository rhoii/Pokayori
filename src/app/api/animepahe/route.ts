import { resolveOnlineEpisode } from '@/lib/scraper/online';
import { authorizedHlsProvider } from '@/lib/streaming/providers/authorized-hls';
import { fetchAnikotoSkipTimes, resolveAnikoto } from '@/lib/scraper/anikoto';
import { resolveMiruro } from '@/lib/scraper/miruro';
import { resolveTmdbAnime } from '@/lib/scraper/tmdbAnime';
import { animeGG } from '@/lib/scraper/animegg';
import { findEpisode } from '@/lib/scraper/animepahe';
import {
  dedupeInFlight,
  isProviderCoolingDown,
  logStreamDiagnostic,
  recordProviderFailure,
  recordProviderSuccess,
  validateResolvedOptions,
  type PlayableOptionLike,
} from '@/lib/media/providerHealth';
import {
  checkProxyRateLimit,
  getClientIp,
  mediaSecurityHeaders,
} from '@/lib/media/proxySecurity';

const PROVIDER_TIMEOUTS: Record<string, number> = {
  anikoto: 14_000,
  miruro: 11_000,
  binge: 7_500,
  online: 9_000,
  hianime: 9_000,
  animegg: 9_000,
  animepahe: 10_000,
};

interface ResolvedEpisodePayload {
  title?: string;
  provider?: string;
  link?: string;
  notice?: string;
  totalEpisodes?: number;
  options: PlayableOptionLike[];
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(`${label} timed out after ${ms}ms`);
      err.name = 'TimeoutError';
      reject(err);
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function episodeResponse(
  source: string,
  data: ResolvedEpisodePayload | null,
  durationMs: number
) {
  const headers = mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' });

  if (!data) {
    recordProviderFailure(source, 'No matching title or episode found');
    logStreamDiagnostic('provider.miss', { source, code: 'NOT_FOUND', durationMs });
    return Response.json(
      {
        error: 'No matching title or episode found',
        code: 'NOT_FOUND',
        provider: source,
        durationMs,
      },
      { status: 404, headers }
    );
  }

  const validOptions = validateResolvedOptions(Array.isArray(data.options) ? data.options : []);
  if (!validOptions.length) {
    const isOutOfRange =
      typeof data.totalEpisodes === 'number' &&
      data.totalEpisodes > 0 &&
      Boolean(data.notice);
    if (!isOutOfRange) {
      recordProviderFailure(source, data.notice || 'No playable video options returned');
    }
    logStreamDiagnostic('provider.empty', {
      source,
      code: isOutOfRange ? 'OUT_OF_RANGE' : 'NO_PLAYABLE_OPTIONS',
      durationMs,
    });
    return Response.json(
      {
        error: data.notice || 'Episode found, but the source returned no playable video',
        code: isOutOfRange ? 'OUT_OF_RANGE' : 'NO_PLAYABLE_OPTIONS',
        provider: source,
        durationMs,
        ...(typeof data.totalEpisodes === 'number' ? { totalEpisodes: data.totalEpisodes } : {}),
      },
      { status: isOutOfRange ? 404 : 502, headers }
    );
  }

  recordProviderSuccess(source);
  logStreamDiagnostic('provider.ok', {
    source,
    options: validOptions.length,
    durationMs,
  });

  return Response.json(
    {
      ...data,
      options: validOptions,
    },
    { headers }
  );
}

export async function GET(req: Request) {
  const headers = mediaSecurityHeaders({ 'Cache-Control': 'private, no-store' });
  const clientIp = getClientIp(req);
  if (!checkProxyRateLimit(clientIp, 'animepahe-api', 120)) {
    return Response.json(
      { error: 'Too many requests. Please wait a moment.', code: 'RATE_LIMITED' },
      { status: 429, headers }
    );
  }

  const params = new URL(req.url).searchParams;
  const title = params.get('title')?.trim();
  const episode = Number(params.get('episode'));
  const year = Number(params.get('year'));
  const rawSource = params.get('source')?.trim().toLowerCase() || 'animepahe';
  const force = params.get('force') === '1';

  if (
    !title ||
    title.length > 200 ||
    !Number.isInteger(episode) ||
    episode < 1 ||
    episode > 9999 ||
    !Number.isInteger(year) ||
    year < 0 ||
    year > 9999
  ) {
    return Response.json(
      { error: 'Invalid episode lookup parameters.', code: 'INVALID_PARAMS' },
      { status: 400, headers }
    );
  }

  if (rawSource === 'online' && !process.env.ONLINE_ANIME_API_URL) {
    return Response.json(
      { error: 'No online API configured', code: 'PROVIDER_UNCONFIGURED', provider: 'online' },
      { status: 503, headers }
    );
  }
  if (rawSource === 'hianime' || rawSource === 'authorized-hls') {
    if (rawSource === 'hianime' || !authorizedHlsProvider.enabled) {
      return Response.json({ error: 'No authorized HLS feed configured for this source.', code: 'PROVIDER_UNCONFIGURED' }, { status: 503, headers });
    }
  }

  if (!force && isProviderCoolingDown(rawSource)) {
    logStreamDiagnostic('provider.cooldown', { source: rawSource });
    return Response.json(
      {
        error: `Provider "${rawSource}" is temporarily cooling down after repeated failures.`,
        code: 'PROVIDER_COOLDOWN',
        provider: rawSource,
      },
      { status: 503, headers }
    );
  }

  const alternative = params.get('alternative')?.trim().slice(0, 160) || undefined;
  const mediaType = params.get('mediaType')?.trim().toLowerCase() || undefined;
  const storyId = params.get('storyId')?.trim().slice(0, 160) || undefined;
  const malRaw = Number(params.get('mal'));
  const mal = Number.isSafeInteger(malRaw) && malRaw > 0 ? malRaw : undefined;
  const aniRaw = Number(params.get('ani'));
  const ani = Number.isSafeInteger(aniRaw) && aniRaw > 0 ? aniRaw : undefined;

  // Skip timings are optional playback decoration. Let the client request
  // them after the stream is already ready instead of blocking source startup.
  if (params.get('skipTimes') === '1') {
    if (!mal) {
      return Response.json({ intro: null, outro: null, durationMs: 0 }, { headers });
    }
    const skipStartedAt = Date.now();
    const skipTimes = await fetchAnikotoSkipTimes(mal, episode);
    return Response.json({ ...skipTimes, durationMs: Date.now() - skipStartedAt }, { headers });
  }

  const dedupeKey = `${rawSource}:${mediaType ?? ''}:${storyId ?? ''}:${title.toLowerCase()}:${year}:${episode}:${mal ?? ''}:${ani ?? ''}`;
  const timeoutMs = PROVIDER_TIMEOUTS[rawSource] ?? 9_000;
  const startedAt = Date.now();

  try {
    const result = await dedupeInFlight<ResolvedEpisodePayload | null>(dedupeKey, () => {
      const work = (async (): Promise<ResolvedEpisodePayload | null> => {
        if (rawSource === 'online') {
          return resolveOnlineEpisode({ title, year, episode, mal, alternative });
        }
        if (rawSource === 'binge') {
          const resolved = await resolveTmdbAnime(title, year, episode, alternative, {
            storyId,
            mal,
            ani,
          });
          if (mediaType === 'anime' && resolved && (resolved.mediaType !== 'anime' || resolved.episode !== episode)) {
            return null;
          }
          return resolved;
        }
        if (rawSource === 'anikoto') {
          return resolveAnikoto(title, episode, alternative, mal, false);
        }
        if (rawSource === 'miruro') {
          return resolveMiruro(title, episode, ani, mal);
        }
        if (rawSource === 'authorized-hls') {
          const result = await authorizedHlsProvider.getSources({ mediaType: 'anime', anilistId: ani, malId: mal, season: 1, episode }, req.signal);
          return { provider: 'Authorized HLS', title, options: result.sources.map(s => ({
            url: s.url, hls: true, label: `${s.language === 'dub' ? 'Dub' : 'Sub'} · ${s.quality || 'Auto'}`,
            tracks: result.subtitles.filter(t => t.format === 'vtt').map(t => ({ src: t.url, label: t.label })),
          })) };
        }
        if (rawSource === 'animegg') {
          return animeGG(title, episode, alternative);
        }
        return findEpisode(title, year, episode, alternative);
      })();
      return withTimeout(work, timeoutMs, rawSource);
    });

    return episodeResponse(rawSource, result, Date.now() - startedAt);
  } catch (error) {
    const durationMs = Date.now() - startedAt;
    const reason = error instanceof Error ? error : undefined;
    const isTimeout = reason?.name === 'TimeoutError' || reason?.name === 'AbortError';
    const code = isTimeout ? 'TIMEOUT' : 'UPSTREAM_ERROR';

    let message = `${rawSource} unavailable`;
    if (isTimeout) {
      message = 'Request timed out';
    } else if (rawSource === 'online') {
      message = reason?.message.startsWith('Online API')
        ? reason.message
        : 'Online API could not be reached or returned invalid data';
    } else if (rawSource === 'anikoto') {
      message = reason?.message.startsWith('Anikoto API HTTP')
        ? reason.message
        : 'Anikoto unavailable';
    } else if (rawSource === 'hianime') {
      message = reason?.message.startsWith('Episode listed')
        ? reason.message
        : 'Could not reach the HiAnime catalog';
    } else if (rawSource === 'animegg') {
      const errCode = (reason?.cause as { code?: string } | undefined)?.code;
      message = reason?.message.startsWith('AnimeGG HTTP')
        ? reason.message
        : reason?.message.startsWith('Blocked by robots')
          ? 'Catalog disallows automated requests'
          : errCode && /^[A-Z_0-9]+$/.test(errCode)
            ? `Connection failed (${errCode})`
            : 'AnimeGG unavailable';
    } else if (rawSource === 'miruro') {
      message = 'Miruro unavailable';
    } else if (rawSource === 'binge') {
      message = 'BingeAPI lookup unavailable';
    } else if (reason?.message) {
      message = reason.message;
    }

    recordProviderFailure(rawSource, message);
    logStreamDiagnostic('provider.error', { source: rawSource, code, message, durationMs });

    return Response.json(
      { error: message, code, provider: rawSource, durationMs },
      { status: isTimeout ? 504 : 502, headers }
    );
  }
}
