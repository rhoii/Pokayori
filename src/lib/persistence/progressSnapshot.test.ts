import { describe, expect, it } from 'vitest';
import { isProgressKey, mergeProgress, readProgressSnapshot, validProgressSnapshot } from './progressSnapshot';

describe('progress persistence', () => {
  it('migrates existing watch, reading, shelf and favorite data without unrelated storage', () => {
    localStorage.clear();
    localStorage.setItem('pokayori:watch-progress:anime', '{"1:2":{"seconds":60}}');
    localStorage.setItem('pokayori:reader:manga:123', '8');
    localStorage.setItem('pokayori_shelf_v1', '{"entries":[]}');
    localStorage.setItem('pokayori:favorites:v1', '["anime"]');
    localStorage.setItem('unrelated', 'private');
    const snapshot = readProgressSnapshot(localStorage);
    expect(Object.keys(snapshot)).toHaveLength(4);
    expect(validProgressSnapshot(snapshot)).toBe(true);
    expect(isProgressKey('unrelated')).toBe(false);
    expect(validProgressSnapshot({ unrelated: 'private' })).toBe(false);
  });

  it('merges independent edits and preserves conflicting local values for recovery', () => {
    const a = 'pokayori:play:a:1:1'; const b = 'pokayori:reader:b:1';
    expect(mergeProgress({ [a]: '10' }, { [a]: '20', [b]: '3' }, { [a]: '30' }))
      .toEqual({ data: { [a]: '30', [b]: '3' }, conflicts: { [a]: '20' } });
    expect(mergeProgress({ [a]: '10' }, {}, { [a]: '10' }).data).toEqual({});
    expect(mergeProgress({}, { [a]: '10' }, {}).data).toEqual({ [a]: '10' });
  });
});
