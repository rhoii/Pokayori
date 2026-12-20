import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/app/globals.css', 'utf8');
const rgb = (hex: string) => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
function luminance(channels: number[]) {
  const [r, g, b] = channels.map(v => {
    const n = v / 255;
    return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}
function contrast(a: number[], b: number[]) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + .05) / (values[1] + .05);
}

describe('featured artwork contrast', () => {
  it('keeps overlay ink readable on bright and dark artwork under the scrim', () => {
    for (const selector of ['featured-story-title', 'featured-story-synopsis', 'featured-story-meta', 'featured-story-rating']) {
      const match = css.match(new RegExp('\\.' + selector + '[^{]*\\{\\s*color:\\s*#([a-f0-9]{6})', 'i'));
      expect(match).not.toBeNull();
      const ink = rgb(match![1]);
      for (const backdrop of [0, 255]) {
        // The lower text area uses the shared desktop and mobile scrim.
        const background = [14, 10, 8].map(c => c * .76 + backdrop * .24);
        expect(contrast(ink, background)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('uses localized, smoothly fading shading on desktop and mobile', () => {
    const expanded = css.match(/\.featured-story-scrim\.is-expanded\s*\{([^}]+)\}/g);
    expect(expanded).toHaveLength(2);
    for (const rule of expanded!) {
      expect(rule).toMatch(/radial-gradient\(ellipse [\d]+% [\d]+% at 0% 100%/);
      expect(rule).toContain('transparent 100%');
      expect(rule).not.toContain('linear-gradient');
    }
    expect(css).toMatch(/@media \(max-width: 767px\)\s*\{[\s\S]*?ellipse 145% 90%/);
  });
});
