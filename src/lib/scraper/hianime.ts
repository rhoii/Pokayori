import type { HiAnime } from 'aniwatch';

const normalize=(s:string)=>s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
type Client=Pick<HiAnime.Scraper,'search'|'getEpisodes'> & {
  getEpisodeSources(id:string,server:'hd-1'|'hd-2',audio:'sub'|'dub'):Promise<{
    sources:{url:string;quality?:string;isM3U8?:boolean}[];
    subtitles?:{lang:string;url:string}[];
  }>;
};
function safe(value:string) {
  try {
    const url=new URL(value);
    return url.protocol==='https:' && !url.password && !url.username && url.hostname.includes('.') && !/^[\d.]+$/.test(url.hostname);
  } catch { return false; }
}

export async function resolveHiAnime(client:Client,title:string,alias:string,episode:number) {
  const names=[...new Set([title,alias].filter(Boolean))];
  const accepted=new Set(names.map(normalize).filter(Boolean));
  let id:string|null=null;
  let failure:unknown;
  for(const query of names) {
    let page;
    try { page=await client.search(query); }
    catch(error) { failure=error; continue; }
    const match=page.animes.find(a=>[a.name,a.jname].some(n=>n && accepted.has(normalize(n))));
    if(match?.id){id=match.id;break;}
  }
  if(!id && failure) throw failure;
  if(!id) return null;
  const listing=await client.getEpisodes(id);
  const target=listing.episodes.find(item=>item.number===episode)?.episodeId;
  if(!target) return null;
  async function tracks(audio:'sub'|'dub') {
    for(const server of ['hd-1','hd-2'] as const) {
      try {
        const data=await client.getEpisodeSources(target!,server,audio);
        const tracks=(data.subtitles||[]).filter(s=>safe(s.url)&&s.lang!=='Thumbnails')
          .map(s=>({src:s.url,label:s.lang||'Subtitles'}))
          .sort((a,b)=>Number(/^English/i.test(b.label))-Number(/^English/i.test(a.label)));
        const options=data.sources.filter(s=>safe(s.url)).map(s=>({
          url:s.url,hls:!!s.isM3U8,tracks,label:[audio==='sub'?'Subbed':'Dubbed',s.quality||'Auto',server].join(' / ')
        }));
        if(options.length) return options;
      } catch { continue; }
    }
    return [];
  }
  const options=(await Promise.all([tracks('sub'),tracks('dub')])).flat();
  if(!options.length) throw new Error('Episode listed but no playable links returned');
  return {title,options,provider:'HiAnime'};
}

