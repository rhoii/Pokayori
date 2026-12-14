import { expect, it } from 'vitest';
import { episodes } from './playback';

it('orders episode matches and skips unrelated videos and previews', () => {
  const content = ['Example - 10', 'Example - 02', 'Example - 03 Preview', 'Other - 01'].map((text,i) =>
    ({videoRenderer:{videoId:'abcdefghij'+i,title:{runs:[{text}]}}}));
  const data = {contents:{twoColumnBrowseResultsRenderer:{tabs:[{expandableTabRenderer:{content}}]}}};
  const html = '<script>var ytInitialData = '+JSON.stringify(data)+';</script>';
  expect(episodes(html,'Example','Test channel').map(v => v.title)).toEqual(['Example - 02','Example - 10']);
});

it('distinguishes blocked pages from empty searches', () => {
  expect(() => episodes('Consent required','Example','Test channel')).toThrow();
});

