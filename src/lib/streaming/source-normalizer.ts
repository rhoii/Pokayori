import type { StreamingResponse, StreamingSource, SubtitleTrack } from './types';
import {
  detectStreamFormat,
  detectSubtitleFormat,
  extractUrlExpiryMs,
  isPlayableSource,
  isValidSubtitleTrack,
} from './source-validator';

function formatRank(src: StreamingSource): number {
  if (src.type === 'hls' && src.isMasterPlaylist) return 0;
  if (src.type === 'hls') return 1;
  if (src.type === 'mp4') return 2;
  return 3; // dash
}

function qualityScore(quality?: string): number {
  if (!quality) return 0;
  const lower = quality.toLowerCase();
  if (lower.includes('4k') || lower.includes('2160')) return 2160;
  const match = /(\d{3,4})p/.exec(lower);
  if (match) return Number(match[1]);
  if (lower.includes('auto') || lower.includes('adaptive')) return 1500;
  return 0;
}

export function normalizeStreamingResponse(raw: StreamingResponse): StreamingResponse {
  const seenUrls = new Set<string>();
  const sources: StreamingSource[] = [];

  for (const item of raw.sources) {
    const type = detectStreamFormat(item.url, item.type);
    const expiresAt = item.expiresAt ?? extractUrlExpiryMs(item.url);
    const normalized: StreamingSource = {
      ...item,
      type,
      expiresAt,
      isMasterPlaylist:
        item.isMasterPlaylist ??
        (type === 'hls' && (/master\.m3u8/i.test(item.url) || item.quality?.toLowerCase() === 'auto')),
    };

    if (!isPlayableSource(normalized)) continue;
    if (seenUrls.has(normalized.url)) continue;
    seenUrls.add(normalized.url);
    sources.push(normalized);
  }

  // HLS-first priority: adaptive master HLS -> single HLS -> MP4 -> DASH, then highest quality
  sources.sort(
    (a, b) => formatRank(a) - formatRank(b) || qualityScore(b.quality) - qualityScore(a.quality)
  );

  const seenSubs = new Set<string>();
  const subtitles: SubtitleTrack[] = [];
  for (const sub of raw.subtitles) {
    const normalizedSub: SubtitleTrack = {
      ...sub,
      format: detectSubtitleFormat(sub.url, sub.format),
    };
    if (!isValidSubtitleTrack(normalizedSub)) continue;
    if (seenSubs.has(normalizedSub.url)) continue;
    seenSubs.add(normalizedSub.url);
    subtitles.push(normalizedSub);
  }

  subtitles.sort(
    (a, b) =>
      Number(Boolean(b.isDefault)) - Number(Boolean(a.isDefault)) ||
      Number(/^en/i.test(b.language) || /^english/i.test(b.label)) -
        Number(/^en/i.test(a.language) || /^english/i.test(a.label))
  );

  const earliestExpiry = sources.reduce<number | undefined>((min, s) => {
    if (typeof s.expiresAt !== 'number') return min;
    return min === undefined ? s.expiresAt : Math.min(min, s.expiresAt);
  }, raw.expiresAt);

  return {
    provider: raw.provider,
    sources,
    subtitles,
    audioTracks: raw.audioTracks ?? [],
    expiresAt: earliestExpiry,
    ...(raw.embedUrl ? { embedUrl: raw.embedUrl } : {}),
  };
}
