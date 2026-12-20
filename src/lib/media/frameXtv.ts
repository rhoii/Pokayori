import type { StellarIdentity } from './stellar';

export const FRAME_XTV_ORIGIN = 'https://framextv.app';
export type FrameXtvIdentity = StellarIdentity;

export function frameXtvUrl(identity: FrameXtvIdentity, options: {
  autoplay: boolean; startAt?: number; muted?: boolean; defaultSub?: string;
}): string {
  const path = identity.type === 'movie' ? `${identity.id}` : `${identity.id}/${identity.season}/${identity.episode}`;
  const url = new URL(`/embed/${path}`, FRAME_XTV_ORIGIN);
  for (const [key, value] of Object.entries({ color: 'E8A65C', controls: '1', progress: '1',
    skipIntro: '1', autoplay: options.autoplay ? '1' : '0' })) url.searchParams.set(key, value);
  if (identity.type === 'tv') {
    url.searchParams.set('episodeSelector', '1');
    url.searchParams.set('nextEpisode', '1');
  }
  if (options.muted) url.searchParams.set('muted', '1');
  if (options.defaultSub) url.searchParams.set('defaultSub', options.defaultSub);
  if (typeof options.startAt === 'number' && Number.isFinite(options.startAt) && options.startAt > 0) {
    url.searchParams.set('t', String(Math.floor(options.startAt)));
  }
  return url.href;
}

const record = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object');
const validNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const integer = (value: unknown, min: number): value is number => validNumber(value) && Number.isSafeInteger(value) && value >= min;

export type FrameXtvMessage =
  | { kind: 'ready' }
  | { kind: 'episodechange'; season: number; episode: number }
  | { kind: 'progress' | 'play' | 'pause' | 'ended'; time?: number; duration?: number };

export function frameXtvMessage(event: MessageEvent, player: Window | null, identity: FrameXtvIdentity): FrameXtvMessage | null {
  if (!player || event.source !== player || event.origin !== FRAME_XTV_ORIGIN || !record(event.data)) return null;
  const data = event.data;
  if (data.id !== undefined && String(data.id) !== String(identity.id)) return null;
  if (data.mediaType !== undefined && data.mediaType !== identity.type) return null;
  if (data.event === 'frameXTV:episodechange') {
    return identity.type === 'tv' && integer(data.season, 0) && integer(data.episode, 1)
      ? { kind: 'episodechange', season: data.season, episode: data.episode } : null;
  }
  if (identity.type === 'tv' && ((data.season !== undefined && data.season !== identity.season) ||
    (data.episode !== undefined && data.episode !== identity.episode))) return null;
  if (data.event === 'frameXTV:ready') return { kind: 'ready' };
  const kinds = ['progress', 'play', 'pause', 'ended'] as const;
  const kind = kinds.find(item => data.event === `frameXTV:${item}`);
  if (!kind || (kind === 'progress' && !validNumber(data.currentTime))) return null;
  return { kind, time: validNumber(data.currentTime) ? data.currentTime : undefined,
    duration: validNumber(data.duration) && data.duration > 0 ? data.duration : undefined };
}

export function frameXtvSeek(player: Window | null, seconds: number): boolean {
  if (!player || !Number.isFinite(seconds) || seconds === 0) return false;
  player.postMessage({ action: 'seekBy', seconds }, FRAME_XTV_ORIGIN);
  return true;
}
