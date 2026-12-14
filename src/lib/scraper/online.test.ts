// @vitest-environment node
import {afterEach,expect,it,vi} from 'vitest';
import {resolveOnlineEpisode} from './online';
afterEach(()=>vi.unstubAllGlobals());
const input={title:'Example',year:2023,episode:2,mal:123,alternative:'Alternate'};
it('requests the exact online episode and only accepts playable HTTPS media',async()=>{
  const fetch=vi.fn(async()=>Response.json({options:[
    {url:'https://media.example/episode.m3u8',label:'HD',tracks:[{src:'https://media.example/en.vtt',label:'English'}]},
    {url:'https://media.example/episode.mp4',label:'MP4'},
    {url:'https://media.example/page.html'},
    {url:'http://media.example/episode.mp4'}
  ]}));
  vi.stubGlobal('fetch',fetch);
  const result=await resolveOnlineEpisode(input,'https://api.example/episode');
  expect(result?.options).toHaveLength(2);
  expect(result?.options[0]).toMatchObject({hls:true,tracks:[{label:'English'}]});
  expect(fetch).toHaveBeenCalledWith(expect.objectContaining({href:expect.stringContaining('episode=2&mal=123')}),expect.anything());
});
it('reports source failure rather than pretending a result is playable',async()=>{
  vi.stubGlobal('fetch',vi.fn(async()=>new Response(null,{status:503})));
  await expect(resolveOnlineEpisode(input,'https://api.example/episode')).rejects.toThrow('HTTP 503');
});
