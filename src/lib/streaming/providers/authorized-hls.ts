import type { StreamingProvider, StreamingRequest, StreamingResponse } from '../types';
import { detectStreamFormat, isPlayableSource } from '../source-validator';

const ID = 'authorized-hls';
const empty = (): StreamingResponse => ({ provider: ID, sources: [], subtitles: [], audioTracks: [] });

/** The endpoint is operator configuration, never supplied by a client. */
export function authorizedFeedUrl(): string | undefined {
  try {
    const url = new URL(process.env.AUTHORIZED_ANIME_HLS_FEED_URL || '');
    if (url.protocol !== 'https:' || url.username || url.password) return undefined;
    return url.href;
  } catch { return undefined; }
}

function httpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Validate the feed's echoed identity before accepting any playable URLs. */
export function parseAuthorizedFeed(data: unknown, request: StreamingRequest): StreamingResponse {
  if (!record(data) || !record(data.identity)) return empty();
  const identity = data.identity;
  if ((!request.anilistId && !request.malId) || !request.episode || !request.season ||
      (request.anilistId && identity.anilistId !== request.anilistId) ||
      (request.malId && identity.malId !== request.malId) ||
      identity.season !== request.season || identity.episode !== request.episode) return empty();
  const result = empty();
  const wanted = request.preferredLanguage?.toLowerCase();
  for (const item of Array.isArray(data.sources) ? data.sources : []) {
    if (!record(item) || !httpsUrl(item.url) || !['sub', 'dub'].includes(String(item.audio))) continue;
    if (wanted && (wanted === 'dub' || wanted === 'en' ? 'dub' : wanted === 'sub' || wanted === 'ja' ? 'sub' : wanted) !== item.audio) continue;
    if (detectStreamFormat(item.url, 'hls') !== 'hls' || /\.(?:mp4|mpd)(?:[?#]|$)/i.test(item.url)) continue;
    const source = { id: `${ID}-${result.sources.length}`, provider: ID, url: item.url, type: 'hls' as const,
      language: item.audio as string, quality: typeof item.quality === 'string' ? item.quality : undefined,
      isMasterPlaylist: item.isMasterPlaylist === true,
      expiresAt: typeof item.expiresAt === 'number' && Number.isFinite(item.expiresAt) ? item.expiresAt : undefined };
    if (isPlayableSource(source)) result.sources.push(source);
  }
  if (!result.sources.length) return result;
  for (const item of Array.isArray(data.subtitles) ? data.subtitles : []) {
    if (!record(item) || !httpsUrl(item.url) || typeof item.label !== 'string' || !item.label.trim() ||
        !['vtt', 'srt', 'ass'].includes(String(item.format))) continue;
    result.subtitles.push({ id: `${ID}-sub-${result.subtitles.length}`, url: item.url,
      label: item.label, language: typeof item.language === 'string' ? item.language : 'und',
      format: item.format as 'vtt' | 'srt' | 'ass', isDefault: item.isDefault === true });
  }
  result.audioTracks = [...new Set(result.sources.map(s => s.language!))].map(language => ({
    id: `${ID}-${language}`, language, label: language === 'dub' ? 'Dub' : 'Sub', isDefault: language === 'sub',
  }));
  return result;
}

export const authorizedHlsProvider: StreamingProvider = {
  id: ID, name: 'Authorized HLS', priority: 20,
  get enabled() { return Boolean(authorizedFeedUrl()); },
  capabilities: { movies: false, tv: false, anime: true, hls: true, mp4: false, subtitles: true, multipleAudio: true },
  async getSources(request, signal) {
    const endpoint = authorizedFeedUrl();
    if (!endpoint || request.mediaType !== 'anime' || (!request.anilistId && !request.malId) || !request.season || !request.episode) return empty();
    const token = process.env.AUTHORIZED_ANIME_HLS_FEED_TOKEN;
    const response = await fetch(endpoint, { method: 'POST', redirect: 'error', cache: 'no-store', signal,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ anilistId: request.anilistId, malId: request.malId, season: request.season, episode: request.episode, audio: request.preferredLanguage }),
    });
    if (!response.ok) return empty();
    return parseAuthorizedFeed(await response.json(), request);
  },
  async checkHealth() { return { status: this.enabled ? 'healthy' : 'unavailable', checkedAt: Date.now() }; },
};
