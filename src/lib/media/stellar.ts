export const STELLAR_ORIGIN = 'https://stellar.rip';

export type StellarIdentity =
  | { type: 'movie'; id: number }
  | { type: 'tv'; id: number; season: number; episode: number };

export function stellarUrl(identity: StellarIdentity, options: {
  autoplay: boolean; startAt?: number;
}): string {
  const path = identity.type === 'movie' ? `movie/${identity.id}` :
    `tv/${identity.id}-${identity.season}-${identity.episode}`;
  const url = new URL(`/en/watch/embed/${path}`, STELLAR_ORIGIN);
  url.searchParams.set('theme', 'E8A65C');
  url.searchParams.set('title', 'false');
  url.searchParams.set('poster', 'true');
  url.searchParams.set('autoPlay', String(options.autoplay));
  if (Number.isFinite(options.startAt) && options.startAt! > 0) {
    url.searchParams.set('startAt', String(Math.floor(options.startAt!)));
  }
  if (identity.type === 'tv') {
    // Pokayori owns episode navigation and auto-next.
    url.searchParams.set('nextButton', 'false');
    url.searchParams.set('autoNext', 'false');
  }
  return url.href;
}

const record = (v: unknown): v is Record<string, unknown> => Boolean(v && typeof v === 'object');

export function stellarMessage(event: MessageEvent, player: Window | null, identity: StellarIdentity):
  { kind: 'ready' } | { kind: 'progress'; name?: string; time: number; duration?: number } | null {
  if (!player || event.source !== player || event.origin !== STELLAR_ORIGIN || !record(event.data)) return null;
  if (event.data.type === 'STELLAR_EMBED_READY') return { kind: 'ready' };
  if (event.data.type !== 'PLAYER_EVENT' && event.data.type !== 'MEDIA_DATA') return null;
  const data: unknown = event.data.data;
  if (event.data.type === 'MEDIA_DATA') {
    if (!record(data) || !record(data[String(identity.id)])) return null;
    const snapshot = data[String(identity.id)] as Record<string, unknown>;
    if (snapshot.id !== identity.id || snapshot.type !== identity.type) return null;
    let progress = snapshot.progress;
    if (identity.type === 'tv') {
      const entry = record(snapshot.show_progress) ? snapshot.show_progress[`s${identity.season}e${identity.episode}`] : null;
      if (record(entry)) progress = entry.progress;
      else if (snapshot.last_season_watched !== identity.season || snapshot.last_episode_watched !== identity.episode) return null;
    }
    if (!record(progress) || typeof progress.watched !== 'number' || !Number.isFinite(progress.watched) || progress.watched < 0) return null;
    return { kind: 'progress', time: progress.watched,
      duration: typeof progress.duration === 'number' && Number.isFinite(progress.duration) && progress.duration > 0
        ? progress.duration : undefined };
  }
  if (!record(data)) return null;
  if (data.tmdbId !== identity.id || data.mediaType !== identity.type ||
      (identity.type === 'tv' && ((data.season !== undefined && Number(data.season) !== identity.season) ||
        (data.episode !== undefined && Number(data.episode) !== identity.episode)))) return null;
  if (typeof data.currentTime !== 'number' || !Number.isFinite(data.currentTime) || data.currentTime < 0) return null;
  return { kind: 'progress', name: typeof data.event === 'string' ? data.event : undefined,
    time: data.currentTime, duration: typeof data.duration === 'number' && Number.isFinite(data.duration) && data.duration > 0
      ? data.duration : undefined };
}
