import { describe, expect, it } from 'vitest';
import { defaultMiruroStreamIndex } from './miruroStreamSelection';

describe('default Shinpachi stream selection', () => {
  it('selects vault-6-direct-1 without changing the available option order', () => {
    const options = [
      { label: 'Subbed · icarus-1-1' },
      { label: 'Subbed · cf01a14a6b812971c1a9197cd89' },
      { label: 'Subbed · vault-6-direct-1' },
      { label: 'Subbed · vault-7-direct-1' },
    ];
    expect(defaultMiruroStreamIndex(options)).toBe(2);
    expect(options.map((option) => option.label)).toEqual([
      'Subbed · icarus-1-1',
      'Subbed · cf01a14a6b812971c1a9197cd89',
      'Subbed · vault-6-direct-1',
      'Subbed · vault-7-direct-1',
    ]);
  });

  it('falls back to the first existing option when vault is unavailable', () => {
    expect(defaultMiruroStreamIndex([
      { label: 'Subbed · icarus-1-1' },
      { label: 'Subbed · cf01a14a6b812971c1a9197cd89' },
    ])).toBe(0);
    expect(defaultMiruroStreamIndex([])).toBe(0);
  });
});
