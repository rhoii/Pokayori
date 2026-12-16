import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearBookmarkSeconds,
  createBookmarkWriter,
  DEFAULT_PLAYER_PREFS,
  formatPlaybackTime,
  loadPlayerPrefs,
  readBookmarkSeconds,
  savePlayerPrefs,
} from './playerPrefs';

describe('playerPrefs', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('returns sensible defaults and persists preference updates', () => {
    expect(loadPlayerPrefs()).toEqual(DEFAULT_PLAYER_PREFS);

    savePlayerPrefs({
      volume: 0.6,
      muted: true,
      speed: 1.5,
      skipStep: 15,
      autoNext: false,
      autoplay: true,
      autoSkip: true,
      theaterMode: true,
      subStyle: { position: 18, size: 22, bold: true, bgOpacity: 75 },
    });

    const loaded = loadPlayerPrefs();
    expect(loaded.volume).toBe(0.6);
    expect(loaded.muted).toBe(true);
    expect(loaded.speed).toBe(1.5);
    expect(loaded.skipStep).toBe(15);
    expect(loaded.autoNext).toBe(false);
    expect(loaded.autoplay).toBe(true);
    expect(loaded.autoSkip).toBe(true);
    expect(loaded.theaterMode).toBe(true);
    expect(loaded.subStyle).toEqual({ position: 18, size: 22, bold: true, bgOpacity: 75 });
  });

  it('throttles bookmark writes to reduce localStorage churn', () => {
    const key = 'pokayori:test:bookmark';
    const write = createBookmarkWriter(key, 5);

    write(10.2);
    expect(readBookmarkSeconds(key)).toBe(10);

    // Within 5s delta: should be ignored
    write(12.9);
    expect(readBookmarkSeconds(key)).toBe(10);

    // >= 5s delta: should persist
    write(16.4);
    expect(readBookmarkSeconds(key)).toBe(16);

    clearBookmarkSeconds(key);
    expect(readBookmarkSeconds(key)).toBe(0);
  });

  it('formats playback timestamps cleanly', () => {
    expect(formatPlaybackTime(0)).toBe('0:00');
    expect(formatPlaybackTime(65)).toBe('1:05');
    expect(formatPlaybackTime(3661)).toBe('1:01:01');
    expect(formatPlaybackTime(-5)).toBe('0:00');
  });
});
