import {resolveOnlineEpisode} from '@/lib/scraper/online';
import {resolveHiAnime} from '@/lib/scraper/hianime';
import {resolveAnikoto} from '@/lib/scraper/anikoto';
import {resolveMiruro} from '@/lib/scraper/miruro';
import {resolveTmdbAnime} from '@/lib/scraper/tmdbAnime';
import {animeGG} from '@/lib/scraper/animegg';
import {findEpisode} from '@/lib/scraper/animepahe';

function episodeResponse(data:{options:unknown[];notice?:string;totalEpisodes?:number}|null) {
  const headers={'Cache-Control':'private, no-store'};
  if(!data) return Response.json({error:'No matching title or episode found'},{status:404,headers});
  if(!data.options.length) return Response.json({error:data.notice || 'Episode found, but the source returned no playable video', ...(typeof data.totalEpisodes==='number'?{totalEpisodes:data.totalEpisodes}:{})},{status:502,headers});
  return Response.json(data,{headers});
}
export async function GET(req:Request) {
  const params = new URL(req.url).searchParams;
  const title = params.get('title')?.trim();
  const episode = Number(params.get('episode'));
  const year = Number(params.get('year'));
  if (!title || title.length>200 || !Number.isInteger(episode) || episode<1 || episode>9999 ||
      !Number.isInteger(year) || year<0 || year>9999) return Response.json(null,{status:400});
  if(params.get('source')==='online') {
    if(!process.env.ONLINE_ANIME_API_URL) return Response.json({error:'No online API configured'},{status:503});
    const mal=Number(params.get('mal'));
    try{
      return episodeResponse(await resolveOnlineEpisode({title,year,episode,mal:Number.isSafeInteger(mal)&&mal>0?mal:undefined,alternative:params.get('alternative')?.slice(0,160)}));
    }catch(error){
      const message=error instanceof Error && error.message.startsWith('Online API') ? error.message : 'Online API could not be reached or returned invalid data';
      return Response.json({error:message},{status:502});
    }
  }
  if(params.get('source')==='binge') {
    try {
      const result=await resolveTmdbAnime(title,year,episode,params.get('alternative')?.slice(0,160));
      return episodeResponse(result);
    } catch {
      return Response.json({error:'BingeAPI lookup unavailable'},{status:502});
    }
  }
  if(params.get('source')==='anikoto') {
    const mal=Number(params.get('mal'));
    try {
      const result=await resolveAnikoto(title,episode,params.get('alternative')?.slice(0,160),Number.isSafeInteger(mal)&&mal>0?mal:undefined);
      return episodeResponse(result);
    } catch(error) {
      const message=error instanceof Error && error.message.startsWith('Anikoto API HTTP') ? error.message : 'Anikoto unavailable';
      return Response.json({error:message},{status:502});
    }
  }
  if(params.get('source')==='miruro') {
    const mal=Number(params.get('mal'));
    const ani=Number(params.get('ani'));
    try {
      const result=await resolveMiruro(title,episode,Number.isSafeInteger(ani)&&ani>0?ani:undefined,Number.isSafeInteger(mal)&&mal>0?mal:undefined);
      return episodeResponse(result);
    } catch {
      return Response.json({error:'Miruro unavailable'},{status:502});
    }
  }
  if(params.get('source')==='hianime') {
    try {
      const {HiAnime}=await import('aniwatch');
      const data=await resolveHiAnime(new HiAnime.Scraper(),title,params.get('alternative')?.slice(0,160)||'',episode);
      return episodeResponse(data);
    } catch(error) {
      const message=error instanceof Error && error.message.startsWith('Episode listed')?error.message:'Could not reach the HiAnime catalog';
      return Response.json({error:message},{status:502});
    }
  }
  if(params.get('source')==='animegg') {
    try {
      const result=await animeGG(title,episode,params.get('alternative')?.slice(0,160));
      return episodeResponse(result);
    } catch(error) {
      const reason=error instanceof Error ? error : undefined;
      const code=(reason?.cause as {code?:string}|undefined)?.code;
      const message=reason?.message.startsWith('AnimeGG HTTP') ? reason.message :
        reason?.name==='AbortError' ? 'Request timed out' :
        reason?.message.startsWith('Blocked by robots') ? 'Catalog disallows automated requests' :
        code && /^[A-Z_0-9]+$/.test(code) ? 'Connection failed ('+code+')' : 'AnimeGG unavailable';
      return Response.json({error:message},{status:502});
    }
  }
  try {
    return episodeResponse(await findEpisode(title,year,episode,params.get('alternative')?.trim().slice(0,160)));
  } catch (error) { return Response.json({error:error instanceof Error ? error.message : "Provider unavailable"},{status:502}); }
}

