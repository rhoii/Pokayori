import type { StreamFormat, StreamingRequest, StreamingSource, SubtitleFormat, SubtitleTrack } from './types';

export function isValidStreamUrl(url: string): boolean {
  if (!url || typeof url !== 'string') return false;
  // Allow internal Pokayori proxy paths or safe HTTP(S) URLs
  if (url.startsWith('/api/hls?') || url.startsWith('/api/cinepro/proxy?')) {
    return true;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

export function detectStreamFormat(url: string, declaredType?: string): StreamFormat {
  const hint = (declaredType ?? '').trim().toLowerCase();
  const cleanUrl = url.toLowerCase();

  // Never mislabel MP4 as HLS
  if (hint === 'mp4' || /\.mp4(?:$|\?|#)/i.test(cleanUrl)) return 'mp4';
  if (hint === 'dash' || /\.mpd(?:$|\?|#)/i.test(cleanUrl)) return 'dash';
  if (hint === 'hls' || hint === 'm3u8' || /\.m3u8(?:$|\?|#)/i.test(cleanUrl)) return 'hls';
  return 'hls';
}

export function detectSubtitleFormat(url: string, declaredFormat?: string): SubtitleFormat {
  const hint = (declaredFormat ?? '').trim().toLowerCase();
  const cleanUrl = url.toLowerCase();
  if (hint === 'ass' || /\.ass(?:$|\?)/i.test(cleanUrl)) return 'ass';
  if (hint === 'srt' || /\.srt(?:$|\?)/i.test(cleanUrl)) return 'srt';
  return 'vtt';
}

export function extractUrlExpiryMs(url: string): number | undefined {
  try {
    const parsed = url.startsWith('/') ? new URL(url, 'http://localhost') : new URL(url);
    const raw =
      parsed.searchParams.get('expires') ||
      parsed.searchParams.get('Expires') ||
      parsed.searchParams.get('exp');
    if (!raw) return undefined;
    const numeric = Number(raw);
    if (!Number.isFinite(numeric) || numeric <= 0) return undefined;
    // Normalize seconds vs milliseconds epoch
    return numeric < 10_000_000_000 ? numeric * 1000 : numeric;
  } catch {
    return undefined;
  }
}

export function validateStreamingRequest(input: unknown): {
  ok: true;
  request: StreamingRequest;
} | {
  ok: false;
  error: string;
} {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Invalid streaming request payload.' };
  }
  const raw = input as Record<string, unknown>;
  const mediaType = raw.mediaType;
  if (mediaType !== 'movie' && mediaType !== 'tv' && mediaType !== 'anime') {
    return { ok: false, error: 'mediaType must be "movie", "tv", or "anime".' };
  }

  const parseOptionalInt = (v: unknown): number | undefined => {
    if (v === undefined || v === null || v === '') return undefined;
    const n = typeof v === 'number' ? v : Number.parseInt(String(v), 10);
    return Number.isSafeInteger(n) && n > 0 ? n : undefined;
  };

  const tmdbId = parseOptionalInt(raw.tmdbId);
  const anilistId = parseOptionalInt(raw.anilistId);
  const malId = parseOptionalInt(raw.malId);
  const season = parseOptionalInt(raw.season);
  const episode = parseOptionalInt(raw.episode);
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 200) : undefined;
  const imdbId =
    typeof raw.imdbId === 'string' && /^tt\d{5,12}$/i.test(raw.imdbId.trim())
      ? raw.imdbId.trim()
      : undefined;
  const preferredLanguage =
    typeof raw.preferredLanguage === 'string' && raw.preferredLanguage.trim()
      ? raw.preferredLanguage.trim().slice(0, 16)
      : undefined;
  const preferredProvider =
    typeof raw.preferredProvider === 'string' && raw.preferredProvider.trim()
      ? raw.preferredProvider.trim().toLowerCase().slice(0, 48)
      : undefined;

  if (!tmdbId && !imdbId && !anilistId && !malId && !title) {
    return { ok: false, error: 'At least one media identifier (tmdbId, imdbId, anilistId, malId, or title) is required.' };
  }

  return {
    ok: true,
    request: {
      mediaType,
      tmdbId,
      imdbId,
      anilistId,
      malId,
      title,
      season,
      episode,
      preferredLanguage,
      preferredProvider,
    },
  };
}

export function isPlayableSource(src: StreamingSource): boolean {
  if (!isValidStreamUrl(src.url)) return false;
  if (typeof src.expiresAt === 'number' && src.expiresAt <= Date.now()) return false;
  return true;
}

export function isStrictHlsSource(src: StreamingSource): boolean {
  if (!isPlayableSource(src)) return false;
  // Never accept MP4 or DASH renamed/mislabeled as HLS
  if (detectStreamFormat(src.url, src.type) !== 'hls') return false;
  return true;
}

export function isValidHlsManifestText(text: string): boolean {
  const trimmed = text.replace(/^\uFEFF/, '').trimStart();
  return trimmed.startsWith('#EXTM3U');
}

export async function verifyHlsManifest(
  url: string,
  signal?: AbortSignal
): Promise<{ valid: boolean; isMasterPlaylist: boolean; reason?: string }> {
  if (!isValidStreamUrl(url)) {
    return { valid: false, isMasterPlaylist: false, reason: 'Invalid manifest URL' };
  }
  if (/\.mp4(?:$|\?|#)/i.test(url)) {
    return { valid: false, isMasterPlaylist: false, reason: 'Direct MP4 rejected in HLS-only mode' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const onAbort = () => controller.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: { Range: 'bytes=0-4095' },
        signal: controller.signal,
        cache: 'no-store',
      });
      if (!res.ok) {
        return { valid: false, isMasterPlaylist: false, reason: `HTTP ${res.status}` };
      }
      const text = (await res.text()).slice(0, 8192);
      if (!isValidHlsManifestText(text)) {
        return { valid: false, isMasterPlaylist: false, reason: 'Manifest does not start with #EXTM3U' };
      }
      return {
        valid: true,
        isMasterPlaylist: text.includes('#EXT-X-STREAM-INF'),
      };
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
    }
  } catch {
    return { valid: false, isMasterPlaylist: false, reason: 'Manifest check timed out or failed' };
  }
}

export function isValidSubtitleTrack(track: SubtitleTrack): boolean {
  return isValidStreamUrl(track.url) && track.label.trim().length > 0;
}
