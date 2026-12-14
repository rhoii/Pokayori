import {it,expect,vi} from 'vitest';
import {compliantFetch} from './httpClient';
import {animeGG} from './animegg';
vi.mock('./httpClient',()=>({compliantFetch:vi.fn()}));

it('uses the Romanized series name, correct season and episode, and preserves both audio versions',async()=>{
  const fetch=vi.mocked(compliantFetch);
  for(const html of [
    '<a href="/series/sousou-no-frieren-season-2"></a>',
    '<a href="/series/sousou-no-frieren"></a>',
    '<b data-version="subbed" data-id="12"></b><b data-id="13" data-version="dubbed"></b>',
    "var videoSources = [{file:'/ep2.mp4',label:'720p'}];",
    'var videoSources = [{"file":"https://cdn.example/dub.m3u8","label":"1080p"}];'
  ]) fetch.mockResolvedValueOnce(new Response(html));
  const result=await animeGG("Frieren: Beyond Journey's End",2);
  expect(result?.link).toBe('https://www.animegg.org/sousou-no-frieren-episode-2');
  expect(result?.options.map(s=>s.label)).toEqual(['subbed / 720p','dubbed / 1080p']);
});
