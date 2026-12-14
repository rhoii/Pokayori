import {expect,it,vi} from 'vitest';
import {resolveHiAnime} from './hianime';

it('matches the requested season and episode and preserves HLS and subtitles',async()=>{
  const search=vi.fn().mockRejectedValueOnce(new Error("search failed")).mockResolvedValue({animes:[{id:'other',name:'Frieren Season 2'},{id:'right',jname:'Sousou no Frieren'}]});
  const getEpisodes=vi.fn().mockResolvedValue({episodes:[{number:2,episodeId:'right?ep=22'}]});
  const getEpisodeSources=vi.fn(async(id:string,server:string,audio:string)=>({
    sources:server==='hd-1'?[]:[{url:'https://example.org/'+audio+'.m3u8',isM3U8:true}],
    subtitles:[{url:'https://example.org/en.vtt',lang:'English'}]
  }));
  const data=await resolveHiAnime({search,getEpisodes,getEpisodeSources},'Frieren','Sousou no Frieren',2);
  expect(search).toHaveBeenLastCalledWith('Sousou no Frieren');
  expect(getEpisodes).toHaveBeenCalledWith('right');
  expect(getEpisodeSources).toHaveBeenCalledWith('right?ep=22','hd-2','sub');
  expect(data?.options).toHaveLength(2);
  expect(data?.options[0]).toMatchObject({hls:true,tracks:[{label:'English'}]});
});
