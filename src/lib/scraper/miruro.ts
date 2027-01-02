const MIRURO_API = (process.env.MIRURO_API_URL || 'https://api.hiyori.tv').replace(/\/$/, '');
const CACHE_TTL_MS = 15 * 60 * 1000;

interface MiruroEpisodeItem {
  id?: string;
  number?: number | string;
}

interface MiruroProviderData {
  episodes?: {
    sub?: MiruroEpisodeItem[];
    dub?: MiruroEpisodeItem[];
  };
}

interface MiruroEpisodesResponse {
  providers?: Record<string, MiruroProviderData>;
}

interface MiruroStream {
  url?: string;
  type?: string;
  server?: string;
  referer?: string;
  quality?: string;
  isActive?: boolean;
  // Some Miruro servers return subtitles alongside each stream instead of
  // on the enclosing watch response. Keep those tracks tied to that stream.
  subtitles?: MiruroSubtitle[];
  tracks?: MiruroSubtitle[];
}

interface MiruroSubtitle {
  file?: string;
  label?: string;
  kind?: string;
  default?: boolean;
}

interface MiruroWatchResponse {
  streams?: MiruroStream[];
  subtitles?: MiruroSubtitle[];
  intro?: { start?: number; end?: number } | null;
  outro?: { start?: number; end?: number } | null;
}

type MiruroSubtitleScope = 'stream' | 'watch';

const episodesCache = new Map<number, { providers: Record<string, MiruroProviderData>; expiresAt: number }>();

// Prioritize Miruro's fast muxed HLS provider (bee) ahead of slower/stalling
// upstreams (sun/s1.keeply.top), while keeping fallback providers available.
const PROVIDER_ORDER = ['bee', 'hop', 'zoro', 'arc', 'kiwi', 'sun'];

async function fetchMiruroJson<T>(path: string, timeoutMs = 7000): Promise<T | null> {
  try {
    const res = await fetch(`${MIRURO_API}${path}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function resolveAniListId(title: string, mal?: number): Promise<number | null> {
  const data = await fetchMiruroJson<{
    results?: { id?: number; idMal?: number | null }[];
  }>(`/search?query=${encodeURIComponent(title)}&per_page=8`);
  const results = data?.results;
  if (!Array.isArray(results) || !results.length) return null;
  if (mal) {
    const malHit = results.find((r) => Number(r.idMal) === mal && r.id);
    if (malHit?.id) return malHit.id;
  }
  return results[0]?.id ?? null;
}

function toSkipRange(r?: { start?: number; end?: number } | null) {
  return r && Number.isFinite(r.start) && Number.isFinite(r.end) && Number(r.end) > Number(r.start)
    ? { start: Number(r.start), end: Number(r.end) }
    : null;
}

function buildHlsProxyUrl(streamUrl: string, referer?: string) {
  const params = new URLSearchParams({ url: streamUrl });
  if (referer && /^https:\/\//i.test(referer)) {
    params.set('ref', referer);
  }
  return `/api/hls?${params.toString()}`;
}

function resolveStreamReferer(stream: MiruroStream) {
  if (stream.referer && /^https:\/\//i.test(stream.referer)) return stream.referer;
  if (!stream.url) return undefined;
  try {
    return `${new URL(stream.url).origin}/`;
  } catch {
    return undefined;
  }
}

export async function resolveMiruro(
  title: string,
  episode: number,
  anilist?: number,
  mal?: number
) {
  const aniId = anilist && anilist > 0 ? anilist : await resolveAniListId(title, mal);
  if (!aniId) return null;

  let cached = episodesCache.get(aniId);
  if (!cached || cached.expiresAt <= Date.now()) {
    const epData = await fetchMiruroJson<MiruroEpisodesResponse>(`/episodes/${aniId}`);
    if (!epData?.providers) return null;
    cached = { providers: epData.providers, expiresAt: Date.now() + CACHE_TTL_MS };
    episodesCache.set(aniId, cached);
  }

  const keys = [
    ...PROVIDER_ORDER.filter((k) => k in cached!.providers),
    ...Object.keys(cached.providers).filter((k) => !PROVIDER_ORDER.includes(k)),
  ];

  let totalEpisodes = 0;
  let primarySubWatchId: string | undefined;
  let fallbackSubWatchId: string | undefined;
  let primaryDubWatchId: string | undefined;
  let fallbackDubWatchId: string | undefined;

  for (const key of keys) {
    const prov = cached.providers[key];
    const subList = prov?.episodes?.sub ?? [];
    const dubList = prov?.episodes?.dub ?? [];
    if (subList.length > totalEpisodes) totalEpisodes = subList.length;
    if (dubList.length > totalEpisodes) totalEpisodes = dubList.length;

    const subHit = subList.find((e) => Number(e.number) === episode)?.id;
    if (subHit) {
      if (!primarySubWatchId) primarySubWatchId = subHit;
      else if (!fallbackSubWatchId && subHit !== primarySubWatchId) fallbackSubWatchId = subHit;
    }
    const dubHit = dubList.find((e) => Number(e.number) === episode)?.id;
    if (dubHit) {
      if (!primaryDubWatchId) primaryDubWatchId = dubHit;
      else if (!fallbackDubWatchId && dubHit !== primaryDubWatchId) fallbackDubWatchId = dubHit;
    }
    if (primarySubWatchId && primaryDubWatchId && fallbackSubWatchId && fallbackDubWatchId) break;
  }

  if (!primarySubWatchId && !primaryDubWatchId) {
    if (totalEpisodes > 0) {
      return {
        title,
        provider: 'Miruro',
        totalEpisodes,
        options: [],
        notice: `Only ${totalEpisodes} episodes available so far.`,
      };
    }
    return null;
  }

  const fetchWatch = (watchId?: string) => {
    if (!watchId) return Promise.resolve(null);
    const cleanPath = watchId.replace(/^\/+/, '');
    return fetchMiruroJson<MiruroWatchResponse>(`/${cleanPath}`, 9000);
  };

  let [subWatch, dubWatch] = await Promise.all([
    fetchWatch(primarySubWatchId),
    fetchWatch(primaryDubWatchId),
  ]);
  if ((!subWatch?.streams?.length && fallbackSubWatchId) || (!dubWatch?.streams?.length && fallbackDubWatchId)) {
    const [fbSub, fbDub] = await Promise.all([
      !subWatch?.streams?.length && fallbackSubWatchId ? fetchWatch(fallbackSubWatchId) : Promise.resolve(null),
      !dubWatch?.streams?.length && fallbackDubWatchId ? fetchWatch(fallbackDubWatchId) : Promise.resolve(null),
    ]);
    if (!subWatch?.streams?.length && fbSub) subWatch = fbSub;
    if (!dubWatch?.streams?.length && fbDub) dubWatch = fbDub;
  }

  const toTracks = (subs: MiruroSubtitle[] = [], referer?: string) =>
    subs
      .filter((s) => typeof s.file === 'string' && /^https:\/\//i.test(s.file) && s.label !== 'Thumbnails')
      .map((s) => ({
        src: buildHlsProxyUrl(s.file!, referer),
        label: s.label || 'Subtitles',
      }))
      .sort((a, b) => Number(/^English/i.test(b.label)) - Number(/^English/i.test(a.label)));

  const options: {
    url: string;
    label: string;
    hls?: boolean;
    tracks?: { src: string; label: string }[];
    subtitleScope?: MiruroSubtitleScope;
    subtitleReferer?: string;
    intro?: { start: number; end: number } | null;
    outro?: { start: number; end: number } | null;
  }[] = [];

  const pushStreams = (watch: MiruroWatchResponse | null, audioLabel: 'Subbed' | 'Dubbed') => {
    if (!watch?.streams?.length) return;
    const hlsStreams = watch.streams.filter(
      (s) => typeof s.url === 'string' && /^https:\/\//i.test(s.url) && (s.type === 'hls' || /\.m3u8/i.test(s.url))
    );
    const seenUrls = new Set<string>();
    const intro = toSkipRange(watch.intro);
    const outro = toSkipRange(watch.outro);
    // Watch-level subtitles on Miruro's sun/ultracloud upstreams validate against
    // the vault/ultracloud referer rather than the miruro.to page referer.
    const watchSubtitleReferer = resolveStreamReferer(
      hlsStreams.find((s) => /ultracloud/i.test(s.referer || '') || /vault/i.test(s.server || '')) ??
        hlsStreams[0] ??
        {}
    );

    for (const stream of hlsStreams) {
      if (!stream.url || seenUrls.has(stream.url)) continue;
      seenUrls.add(stream.url);
      const suffix = stream.server || stream.quality || 'HLS';
      const streamTracks = stream.subtitles ?? stream.tracks;
      const subtitleScope: MiruroSubtitleScope = streamTracks ? 'stream' : 'watch';
      const streamReferer = streamTracks ? resolveStreamReferer(stream) : (watchSubtitleReferer ?? resolveStreamReferer(stream));
      options.push({
        url: buildHlsProxyUrl(stream.url, stream.referer),
        label: `${audioLabel} · ${suffix}`,
        hls: true,
        // A stream-level list is authoritative, including an empty list. Do
        // not silently borrow another stream's tracks when the provider has
        // explicitly said this server has none. Older responses expose one
        // watch-level list, which remains supported as the provider's shared
        // track set when no stream-level field was returned.
        tracks: toTracks(
          stream.subtitles ?? stream.tracks ?? watch.subtitles,
          streamReferer,
        ),
        subtitleScope,
        subtitleReferer: streamReferer,
        intro,
        outro,
      });
    }
  };

  pushStreams(subWatch, 'Subbed');
  pushStreams(dubWatch, 'Dubbed');

  if (!options.length) return null;

  return {
    title,
    provider: 'Miruro',
    totalEpisodes: totalEpisodes || undefined,
    options,
  };
}
