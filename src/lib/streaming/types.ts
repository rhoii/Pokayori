export type StreamMediaType = 'movie' | 'tv' | 'anime';
export type StreamFormat = 'hls' | 'mp4' | 'dash';
export type SubtitleFormat = 'vtt' | 'srt' | 'ass';
export type HealthStatus = 'healthy' | 'degraded' | 'unavailable';

export interface StreamingRequest {
  mediaType: StreamMediaType;
  tmdbId?: number;
  imdbId?: string;
  anilistId?: number;
  malId?: number;
  title?: string;
  season?: number;
  episode?: number;
  preferredLanguage?: string;
  preferredProvider?: string;
}

export interface StreamingSource {
  id: string;
  provider: string;
  url: string;
  type: StreamFormat;
  quality?: string;
  language?: string;
  label?: string;
  isMasterPlaylist?: boolean;
  expiresAt?: number;
}

export interface HlsSource {
  id: string;
  provider: string;
  url: string;
  type: 'hls';
  quality?: string;
  language?: string;
  label?: string;
  isMasterPlaylist?: boolean;
  expiresAt?: number;
}

export interface SubtitleTrack {
  id: string;
  url: string;
  language: string;
  label: string;
  format: SubtitleFormat;
  isDefault?: boolean;
}

export interface AudioTrack {
  id: string;
  language: string;
  label: string;
  isDefault?: boolean;
}

export interface StreamingResponse {
  provider: string;
  sources: StreamingSource[];
  subtitles: SubtitleTrack[];
  audioTracks: AudioTrack[];
  expiresAt?: number;
  embedUrl?: string;
}

export interface HlsStreamingResponse {
  provider: string;
  sources: HlsSource[];
  subtitles: SubtitleTrack[];
  audioTracks: AudioTrack[];
  expiresAt?: number;
}

export interface ProviderHealth {
  status: HealthStatus;
  latencyMs?: number;
  checkedAt: number;
  reason?: string;
}

export interface ProviderCapabilities {
  movies: boolean;
  tv: boolean;
  anime: boolean;
  hls: boolean;
  mp4: boolean;
  subtitles: boolean;
  multipleAudio: boolean;
  embedOnly?: boolean;
}

export interface StreamingProvider {
  id: string;
  name: string;
  enabled: boolean;
  priority: number;
  capabilities: ProviderCapabilities;
  getSources(request: StreamingRequest, signal?: AbortSignal): Promise<StreamingResponse>;
  checkHealth(): Promise<ProviderHealth>;
}

export interface ProviderSummary {
  id: string;
  name: string;
  enabled: boolean;
  priority: number;
  capabilities: ProviderCapabilities;
  health: ProviderHealth;
  primaryFormat: 'HLS' | 'MP4' | 'Embed';
}

export interface FallbackAttempt {
  provider: string;
  ok: boolean;
  latencyMs: number;
  sourceCount: number;
  error?: string;
  errorCode?: string;
}

export interface ResolvedStreamingResult {
  ok: boolean;
  response: StreamingResponse | null;
  attempts: FallbackAttempt[];
  fromCache?: boolean;
  error?: string;
  errorCode?: string;
}
