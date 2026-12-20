export const BINGE_PLAYER_ORIGIN = 'https://bingeapi.st';

export function bingeSeekTarget(time: number, duration: number, delta: number): number | null {
  if (!Number.isFinite(time) || !Number.isFinite(duration) || duration <= 0 ||
      time < 0 || !Number.isFinite(delta)) return null;
  return Math.min(duration, Math.max(0, time + delta));
}

export function isBingePlayerMessage(event: MessageEvent, frame: Window | null): boolean {
  return Boolean(frame && event.source === frame && event.origin === BINGE_PLAYER_ORIGIN &&
    event.data && typeof event.data === 'object' && event.data.source === 'bingeapi_player');
}
