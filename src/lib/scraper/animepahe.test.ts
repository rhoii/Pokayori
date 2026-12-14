import {afterEach,expect,it,vi} from 'vitest';
import {compliantFetch} from './httpClient';
import {apiEpisode,findEpisode,streams,parseEpisodeLink,resolveEpisodeLink} from './animepahe';
afterEach(()=>{vi.unstubAllGlobals();});
vi.mock('./httpClient',()=>({compliantFetch:vi.fn()}));

it('only accepts supported player embeds and keeps quality metadata',()=>{
  expect(streams('<iframe src="https://bad.example/e/abc"></iframe><button data-src="https://kwik.si/e/abc" data-resolution="720" data-audio="jpn"></button>'))
    .toEqual([{url:'https://kwik.si/e/abc',label:'720p · jpn'}]);
});

it('keeps the episode link if the player page is unavailable',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('',{status:503})));
  vi.mocked(compliantFetch)
    .mockResolvedValueOnce(Response.json({data:[{session:'series1',title:'Example',year:2022}]}))
    .mockResolvedValueOnce(Response.json({data:[{episode:2,session:'episode2'}]}))
    .mockResolvedValueOnce(new Response('',{status:403}));
  expect(await findEpisode('Example',2022,2)).toMatchObject({link:'https://animepahe.pw/play/series1/episode2',options:[]});
});

it.each([true,false])('loads API episodes and validates embeds (Pal=%s)',async pal=>{
  const series = [{session:'series1',title:'Example',year:2022}];
  const entries = [{session:'episode2',...(pal?{number:2}:{episode:2})}];
  const sources = [{url:'https://bad.example/e/abc'},{url:'https://kwik.si/e/xyz',quality:'720p',audio:'jpn'}];
  const mock = vi.fn().mockResolvedValueOnce(Response.json(pal?series:{data:series}))
    .mockResolvedValueOnce(Response.json(pal?entries:{data:entries}))
    .mockResolvedValueOnce(Response.json(pal?sources:{sources}));
  vi.stubGlobal('fetch',mock);
  const result = await apiEpisode('https://example.org',pal,'Example',2022,2);
  expect(result?.options).toEqual([{url:'https://kwik.si/e/xyz',label:'720p / jpn'}]);
  expect(mock.mock.calls[2][0]).toContain(pal?'/sources?anime_session=series1':'/api/play/series1?episodeId=episode2');
});
it('checks sibling fields after metadata and supports nested lists',async()=>{
  vi.stubGlobal('fetch',vi.fn()
    .mockResolvedValueOnce(Response.json({anime:{count:1},searchResults:[{title:'Example',session:'series1'}]}))
    .mockResolvedValueOnce(Response.json({episodes:[],payload:{releaseList:[{episode:1,session:'entry11'}]}}))
    .mockResolvedValueOnce(Response.json({sources:{high:{url:'https://kwik.si/e/test'}}})));
  const result = await apiEpisode('https://example.org',false,'Example',2022,1);
  expect(result?.options[0].url).toBe('https://kwik.si/e/test');
});

it('identifies a provider error without returning its raw contents',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({success:false,error:'private details'})));
  await expect(apiEpisode('https://example.org',false,'Example',2022,1)).rejects.toThrow('Title search failed at the provider');
});
it('recognizes a provider error even when HTTP succeeds',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(Response.json({status:503,message:'Request failed'})));
  await expect(apiEpisode('https://example.org',false,'Example',2022,1)).rejects.toThrow('Title search: provider unavailable (503)');
});
it('rejects unrelated titles from the same year',async()=>{
  const lookup=vi.fn().mockResolvedValueOnce(Response.json([{title:'Wrong series',year:2024,session:'wrong123'}]));
  vi.stubGlobal('fetch',lookup);
  expect(await apiEpisode('https://example.org',true,'Requested series',2024,1)).toBeNull();
  expect(lookup).toHaveBeenCalledTimes(1);
});
it('retains signed HLS playlists and prefers them over iframe fallbacks',async()=>{
  const mock=vi.fn().mockResolvedValueOnce(Response.json([{title:'Example',session:'series01'}]))
    .mockResolvedValueOnce(Response.json([{number:1,session:'episode01'}]))
    .mockResolvedValueOnce(Response.json({sources:[
      {url:'https://kwik.si/e/player',m3u8:'https://stream.example/file.m3u8?token=xyz',quality:'720p'},
      {file:'javascript:bad.mp4'},{file:'http://stream.example/video.mp4'}]}));
  vi.stubGlobal('fetch',mock);
  const result=await apiEpisode('https://example.org',false,'Example',2024,1);
  expect(result?.options.map(v=>v.url)).toEqual(['https://stream.example/file.m3u8?token=xyz','https://kwik.si/e/player']);
});
it('recovers from a failed API and unavailable primary catalog using a direct video source',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('',{status:502})));
  vi.mocked(compliantFetch)
    .mockResolvedValueOnce(new Response('',{status:503}))
    .mockResolvedValueOnce(Response.json({data:[{session:'series1',title:'Example',year:2022}]}))
    .mockResolvedValueOnce(Response.json({data:[{episode:1,session:'episode1'}]}))
    .mockResolvedValueOnce(new Response('<video><source src="https://cdn.example/ep1.m3u8"></video>'));
  const result=await findEpisode('Example',2022,1);
  expect(result?.link).toBe('https://animepahe.si/play/series1/episode1');
  expect(result?.options[0].url).toBe('https://cdn.example/ep1.m3u8');
});

it('accepts a full episode URL and requests only the exact episode page',async()=>{
  const link='https://animepahe.pw/play/e7149a20-a9c0-26b2-7aad-7905cf8550cf/d1dcf861435a1aad03ed4a7c084863e4376e1eabc786c2e0a6d8155d1ccbb57e';
  expect(parseEpisodeLink(link)?.series).toHaveLength(36);
  expect(parseEpisodeLink(link)?.episode).toHaveLength(64);
  vi.mocked(compliantFetch).mockReset();
  vi.mocked(compliantFetch).mockResolvedValueOnce(new Response('<video src="https://media.example/video.mp4"></video>'));
  expect(await resolveEpisodeLink(link,'Example')).toMatchObject({link,options:[{url:'https://media.example/video.mp4'}]});
  expect(compliantFetch).toHaveBeenCalledTimes(1);
  expect(compliantFetch).toHaveBeenCalledWith(link,expect.anything());
  vi.mocked(compliantFetch).mockResolvedValueOnce(new Response('',{status:403}));
  await expect(resolveEpisodeLink(link,'Example')).rejects.toThrow('Episode page returned HTTP 403');
});

it('rejects links outside the two known AnimePahe hosts',()=>{
  expect(parseEpisodeLink('https://animepahe.pw.evil.example/play/series1/episode1')).toBeNull();
  expect(parseEpisodeLink('https://animepahe.pw@evil.example/play/series1/episode1')).toBeNull();
  expect(parseEpisodeLink('https://animepahe.pw/play/series1/episode1?url=http://localhost')).toBeNull();
});
