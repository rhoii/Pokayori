import { describe, expect, it } from 'vitest';
import { bufferedRangeAtTime, isTimeBuffered, readBufferedRanges } from './animeBuffering';

describe('anime seek buffering detection', () => {
  const ranges = {
    length: 2,
    start: (index: number) => index === 0 ? 0 : 40,
    end: (index: number) => index === 0 ? 20 : 65,
  } as TimeRanges;

  it('recognizes seek targets inside actual buffered ranges', () => {
    expect(isTimeBuffered(ranges, 12)).toBe(true);
    expect(isTimeBuffered(ranges, 50)).toBe(true);
    expect(isTimeBuffered(ranges, 65.05)).toBe(true);
  });

  it('treats gaps and positions outside the buffered ranges as unbuffered', () => {
    expect(isTimeBuffered(ranges, 30)).toBe(false);
    expect(isTimeBuffered(ranges, 75)).toBe(false);
  });

  it('clamps and sorts the active element ranges while keeping real gaps visible', () => {
    const actual = {
      length: 4,
      start: (index: number) => [41, -2, 12, 40][index],
      end: (index: number) => [65, 8, 20, 42][index],
    } as TimeRanges;
    expect(readBufferedRanges(actual, 60)).toEqual([
      { start: 0, end: 8 },
      { start: 12, end: 20 },
      { start: 40, end: 60 },
    ]);
  });

  it('merges only ranges that touch and ignores invalid durations', () => {
    const touching = {
      length: 3,
      start: (index: number) => [0, 12, 20][index],
      end: (index: number) => [12, 20, 22][index],
    } as TimeRanges;
    expect(readBufferedRanges(touching, 100)).toEqual([{ start: 0, end: 22 }]);
    expect(readBufferedRanges(touching, 0)).toEqual([]);
  });

  it('keeps only the buffered interval containing the playhead after a seek', () => {
    const actual = [{ start: 0, end: 25 }, { start: 60, end: 75 }];
    expect(bufferedRangeAtTime(actual, 20)).toEqual([{ start: 0, end: 25 }]);
    expect(bufferedRangeAtTime(actual, 65)).toEqual([{ start: 60, end: 75 }]);
    expect(bufferedRangeAtTime(actual, 40)).toEqual([]);
  });
});
