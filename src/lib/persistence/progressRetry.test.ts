import { describe, expect, it } from 'vitest';
import { progressRetryDelay } from './progressRetry';

describe('progress retry delays', () => {
  it('backs off and limits quick retries', () => {
    expect([1, 2, 3, 4].map(n => progressRetryDelay(n, 503))).toEqual([2000, 4000, 8000, 300000]);
    expect(progressRetryDelay(1, 503, '300')).toBe(300000);
    expect(progressRetryDelay(4, 503, '10')).toBe(300000);
    expect(progressRetryDelay(1, 403)).toBe(300000);
  });
});
