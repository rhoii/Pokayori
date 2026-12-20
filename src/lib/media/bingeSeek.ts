export const BINGE_PLAYER_ORIGIN = 'https://bingeapi.st';

export function isBingePlayerMessage(event: MessageEvent, frame: Window | null): boolean {
  return Boolean(frame && event.source === frame && event.origin === BINGE_PLAYER_ORIGIN &&
    event.data && typeof event.data === 'object' && event.data.source === 'bingeapi_player');
}
