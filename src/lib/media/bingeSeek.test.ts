import { describe, expect, it } from 'vitest';
import { BINGE_PLAYER_ORIGIN, isBingePlayerMessage } from './bingeSeek';

describe('BingeBang seeking', () => {
  it('accepts only messages from the expected player window and origin', () => {
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);
    const source = frame.contentWindow!;
    const message = (origin: string, sender: Window | null) =>
      new MessageEvent('message', { origin, source: sender, data: { source: 'bingeapi_player' } });
    expect(isBingePlayerMessage(message(BINGE_PLAYER_ORIGIN, source), source)).toBe(true);
    expect(isBingePlayerMessage(message('https://evil.example', source), source)).toBe(false);
    expect(isBingePlayerMessage(message(BINGE_PLAYER_ORIGIN, null), source)).toBe(false);
    frame.remove();
  });
});
