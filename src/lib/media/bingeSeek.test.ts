import { describe, expect, it } from 'vitest';
import { BINGE_PLAYER_ORIGIN, bingeSeekTarget, isBingePlayerMessage } from './bingeSeek';

describe('BingeBang seeking', () => {
  it('clamps seeks and rejects unknown timing', () => {
    expect(bingeSeekTarget(2, 100, -5)).toBe(0);
    expect(bingeSeekTarget(98, 100, 5)).toBe(100);
    expect(bingeSeekTarget(30, 100, 5)).toBe(35);
    expect(bingeSeekTarget(30, Infinity, 5)).toBeNull();
    expect(bingeSeekTarget(NaN, 100, 5)).toBeNull();
  });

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
