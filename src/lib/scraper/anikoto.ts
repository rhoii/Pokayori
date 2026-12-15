import { load } from 'cheerio';
import { megaPlayUrl, megaVidUrl } from '@/lib/media/providers';
import { extractMegaPlayDetails } from '@/lib/scraper/megaplay';

const ANIKOTO_BASE = 'https://anikototv.to';
const ANIKOTO_DDNS = process.env.ANIKOTO_DDNS_URL || 'https://anikoto.ddns.me';
const ANIKOTO_API = process.env.ANIKOTO_API_URL || 'https://anikoto-api-glng.onrender.com';

const HEADERS = {
  'user-agent':
    'Mozilla/5.0 (Linux; Android 6.0; Nexus 5 Build/MRA58N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Mobile Safari/537.36',
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  cookie: 'country_code=US',
};

type AnikotoEpisode = {
  num?: string | number;
  malid?: string | number;
  title?: string;
  data_id?: string | number;
};

const CACHE_TTL_MS = 15 * 60 * 1000;
const seriesCache = new Map<string, { slug: string; episodes: AnikotoEpisode[]; expiresAt: number }>();

const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

function isTitleMatch(candidateTitle: string | undefined, accepted: Set<string>): boolean {
  if (!candidateTitle) return false;
  const norm = normalize(candidateTitle);
  if (!norm) return false;
  if (accepted.has(norm)) return true;
  for (const target of accepted) {
    if (target.length >= 4 && (norm.includes(target) || target.includes(norm))) {
      return true;
    }
  }
  return false;
}

export function extractAnikotoCandidates(html: string) {
  const $ = load(html);
  const seen = new Set<string>();
  const candidates: { slug: string; title: string }[] = [];
  $('a[href*="/watch/"]').each((_, el) => {
    const href = $(el).attr('href') || '';
    const match = /(?:^|\/)watch\/([a-z0-9-]+)(?:\/|$)/i.exec(href);
    if (!match) return;
    const slug = match[1];
    if (seen.has(slug)) return;
    seen.add(slug);
    const title = ($(el).attr('title') || $(el).text() || '').trim();
    candidates.push({ slug, title });
  });
  return candidates;
}

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': HEADERS['user-agent'] },
    signal: AbortSignal.timeout(9000),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('Anikoto API HTTP ' + res.status);
  return res.json() as Promise<T>;
}

async function resolveDataId(slug: string): Promise<string | null> {
  try {
    const res = await fetch(`${ANIKOTO_BASE}/watch/${slug}/ep-1`, {
      headers: HEADERS,
      signal: AbortSignal.timeout(7000),
      cache: 'no-store',
    });
    if (res.ok) {
      const $ = load(await res.text());
      const id = $('#watch-main').attr('data-id');
      if (id && /^\d+$/.test(id)) return id;
    }
  } catch {
    // Fall back to the Anikoto-API /page endpoint below.
  }
  const id = await fetchJson<string | number | null>(
    `${ANIKOTO_API.replace(/\/$/, '')}/page?name=${encodeURIComponent(slug)}`
  );
  return id && /^\d+$/.test(String(id)) ? String(id) : null;
}

const MEGAPLAY_SERVERS = ['s-2', 's-3', 's-4', 's-1'] as const;

async function findMegaPlayServer(epId: string, lang: 'sub' | 'dub'): Promise<string | null> {
  for (const server of MEGAPLAY_SERVERS) {
    try {
      const res = await fetch(`https://megaplay.buzz/stream/${server}/${epId}/${lang}`, {
        headers: { Referer: `${ANIKOTO_BASE}/`, 'User-Agent': HEADERS['user-agent'] },
        signal: AbortSignal.timeout(4000),
        cache: 'no-store',
      });
      if (!res.ok) continue;
      const html = await res.text();
      if (!/<title>Error\s*-\s*MegaPlay<\/title>/i.test(html)) return server;
    } catch {
      continue;
    }
  }
  return null;
}

async function resolveViaDdns(
  names: string[],
  accepted: Set<string>,
  mal?: number
): Promise<{ slug: string; episodes: AnikotoEpisode[] } | null> {
  let slug = '';
  for (const name of names.slice(0, 2)) {
    try {
      const data = await fetchJson<{
        ok?: boolean;
        data?: { results?: { slug?: string; title?: string; titleJp?: string }[] };
      }>(`${ANIKOTO_DDNS.replace(/\/$/, '')}/api/search?keyword=${encodeURIComponent(name)}`);
      const results = data?.data?.results || [];
      if (!results.length) continue;
      const exact = results.find(
        (r) =>
          (r.title && accepted.has(normalize(r.title))) ||
          (r.titleJp && accepted.has(normalize(r.titleJp)))
      );
      const loose = exact ?? results.find((r) => isTitleMatch(r.title, accepted) || isTitleMatch(r.titleJp, accepted));
      slug = loose?.slug || '';
      if (slug) break;
    } catch {
      continue;
    }
  }
  if (!slug) return null;

  try {
    const detail = await fetchJson<{
      ok?: boolean;
      data?: {
        episodes?: {
          episodes?: { number?: string | number; id?: string | number; dataMal?: string | number }[];
        };
      };
    }>(`${ANIKOTO_DDNS.replace(/\/$/, '')}/api/anime/${encodeURIComponent(slug)}`);
    const raw = detail?.data?.episodes?.episodes || [];
    if (!raw.length) return null;
    if (mal && raw[0]?.dataMal && Number(raw[0].dataMal) !== mal) {
      return null;
    }
    const episodes: AnikotoEpisode[] = raw.map((e) => ({
      num: e.number,
      malid: e.dataMal,
      data_id: e.id,
    }));
    return { slug, episodes };
  } catch {
    return null;
  }
}

type AniSkipResponse = {
  found?: boolean;
  results?: { skipType?: string; interval?: { startTime?: number; endTime?: number } }[];
};

async function fetchAniSkip(
  malId: number,
  episode: number
): Promise<{ intro: { start: number; end: number } | null; outro: { start: number; end: number } | null }> {
  try {
    const res = await fetch(
      `https://api.aniskip.com/v2/skip-times/${malId}/${episode}?types[]=op&types[]=ed&episodeLength=0`,
      { signal: AbortSignal.timeout(2500), cache: 'no-store' }
    );
    if (!res.ok) return { intro: null, outro: null };
    const data = (await res.json()) as AniSkipResponse;
    if (!data?.found || !Array.isArray(data.results)) return { intro: null, outro: null };
    const toRange = (type: string) => {
      const hit = data.results?.find((r) => r.skipType === type)?.interval;
      if (
        hit &&
        Number.isFinite(hit.startTime) &&
        Number.isFinite(hit.endTime) &&
        Number(hit.endTime) > Number(hit.startTime)
      ) {
        return { start: Number(hit.startTime), end: Number(hit.endTime) };
      }
      return null;
    };
    return { intro: toRange('op'), outro: toRange('ed') };
  } catch {
    return { intro: null, outro: null };
  }
}

export async function resolveAnikoto(
  title: string,
  episode: number,
  alternative?: string,
  mal?: number
) {
  const names = [...new Set([title, alternative].filter((s): s is string => !!s?.trim()))];
  const accepted = new Set(names.map(normalize).filter(Boolean));
  const cacheKey = `${names[0] || ''}:${mal || 0}`.toLowerCase();

  let cached = seriesCache.get(cacheKey);
  if (!cached || cached.expiresAt <= Date.now()) {
    const ddns = await resolveViaDdns(names, accepted, mal);
    if (ddns) {
      cached = { ...ddns, expiresAt: Date.now() + CACHE_TTL_MS };
      seriesCache.set(cacheKey, cached);
    }
  }
  if (!cached || cached.expiresAt <= Date.now()) {
    let slug = '';
    for (const name of names.slice(0, 2)) {
      const res = await fetch(`${ANIKOTO_BASE}/filter?keyword=${encodeURIComponent(name)}`, {
        headers: HEADERS,
        signal: AbortSignal.timeout(7000),
        cache: 'no-store',
      });
      if (!res.ok) continue;
      const candidates = extractAnikotoCandidates(await res.text());
      if (!candidates.length) continue;
      const exact = candidates.find((c) => c.title && accepted.has(normalize(c.title)));
      const loose = exact ?? candidates.find((c) => isTitleMatch(c.title, accepted));
      slug = loose?.slug || '';
      if (slug) break;
    }
    if (!slug) return null;

    const dataId = await resolveDataId(slug);
    if (!dataId) return null;

    const episodes = await fetchJson<AnikotoEpisode[]>(
      `${ANIKOTO_API.replace(/\/$/, '')}/episodes?id=${encodeURIComponent(dataId)}`
    );
    if (!Array.isArray(episodes) || !episodes.length) return null;

    cached = { slug, episodes, expiresAt: Date.now() + CACHE_TTL_MS };
    seriesCache.set(cacheKey, cached);
  }

  const entry = cached.episodes.find((ep) => Number(ep.num) === episode);
  if (!entry) {
    return {
      title,
      provider: 'Anikoto',
      totalEpisodes: cached.episodes.length,
      options: [],
      notice: `Only ${cached.episodes.length} episodes available so far.`,
    };
  }
  if (mal && entry.malid && Number(entry.malid) !== mal) return null;

  const resolvedMal = Number(entry.malid) || mal;
  if (!resolvedMal || !Number.isSafeInteger(resolvedMal) || resolvedMal <= 0) return null;

  const subEmbed = megaPlayUrl(episode, false, resolvedMal);
  const dubEmbed = megaPlayUrl(episode, true, resolvedMal);

  const [subStream, dubStream] = await Promise.all([
    extractMegaPlayDetails(subEmbed).catch(() => null),
    extractMegaPlayDetails(dubEmbed).catch(() => null),
  ]);

  const options: {
    url: string;
    label: string;
    hls?: boolean;
    tracks?: { src: string; label: string }[];
    intro?: { start: number; end: number } | null;
    outro?: { start: number; end: number } | null;
  }[] = [];

  const toTracks = (tracks: { file: string; label?: string }[]) =>
    tracks
      .filter((t) => typeof t.file === 'string' && t.file.startsWith('https://') && t.label !== 'Thumbnails')
      .map((t) => ({
        src: `/api/hls?url=${encodeURIComponent(t.file)}`,
        label: t.label || 'Subtitles',
      }))
      .sort((a, b) => Number(/^English/i.test(b.label)) - Number(/^English/i.test(a.label)));

  const hasSubSkip = Boolean(subStream?.intro || subStream?.outro);
  const hasDubSkip = Boolean(dubStream?.intro || dubStream?.outro);
  const needsSkipFallback =
    (Boolean(subStream?.sources[0]?.url) && !hasSubSkip) ||
    (Boolean(dubStream?.sources[0]?.url) && !hasDubSkip);
  const aniSkip = needsSkipFallback ? await fetchAniSkip(resolvedMal, episode) : { intro: null, outro: null };

  if (subStream?.sources[0]?.url) {
    options.push({
      url: `/api/hls?url=${encodeURIComponent(subStream.sources[0].url)}`,
      label: 'Subbed · HLS (Ad-free)',
      hls: true,
      tracks: toTracks(subStream.tracks),
      intro: subStream.intro ?? (hasSubSkip ? null : aniSkip.intro),
      outro: subStream.outro ?? (hasSubSkip ? null : aniSkip.outro),
    });
  }
  if (dubStream?.sources[0]?.url) {
    options.push({
      url: `/api/hls?url=${encodeURIComponent(dubStream.sources[0].url)}`,
      label: 'Dubbed · HLS (Ad-free)',
      hls: true,
      tracks: toTracks(dubStream.tracks),
      intro: dubStream.intro ?? (hasDubSkip ? null : aniSkip.intro),
      outro: dubStream.outro ?? (hasDubSkip ? null : aniSkip.outro),
    });
  }

  options.push(
    { url: subEmbed, label: 'Subbed · Gintoki' },
    { url: dubEmbed, label: 'Dubbed · Gintoki' },
    { url: megaVidUrl(resolvedMal, episode, false), label: 'Subbed · Kagura' },
    { url: megaVidUrl(resolvedMal, episode, true), label: 'Dubbed · Kagura' }
  );

  return {
    title,
    provider: 'Anikoto',
    link: `${ANIKOTO_BASE}/watch/${cached.slug}/ep-${episode}`,
    totalEpisodes: cached.episodes.length,
    options,
  };
}
