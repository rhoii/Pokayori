import {load} from 'cheerio';
import {compliantFetch} from './httpClient';

const site = 'https://animepahe.pw';
const token = /^[a-zA-Z0-9-]{6,100}$/;
type Series = {title:string;year:number;session:string};
type Release = {episode:number;session:string};
async function get(path:string,origin:string) {
  const response = await compliantFetch(origin+path,{maxRetries:0,timeoutMs:7000});
  if (!response.ok) throw new Error('HTTP '+response.status);
  return response;
}

export function parseEpisodeLink(value:string) {
  try {
    const url=new URL(value);
    if(url.protocol!=='https:' || !['animepahe.pw','animepahe.si'].includes(url.hostname) ||
      url.username || url.password || url.port || url.search || url.hash) return null;
    const match=/^\/play\/([0-9a-zA-Z-]{6,100})\/([0-9a-zA-Z-]{6,100})\/?$/.exec(url.pathname);
    if(!match) return null;
    return {origin:url.origin,path:'/play/'+match[1]+'/'+match[2],series:match[1],episode:match[2]};
  } catch {return null;}
}

export async function resolveEpisodeLink(value:string,title:string) {
  const info=parseEpisodeLink(value);
  if(!info) throw new Error('Invalid AnimePahe episode URL');
  let response:Response;
  try {response=await get(info.path,info.origin);}
  catch(error){
    const reason=error instanceof Error?error.message:'Connection failed';
    if(/^HTTP \d{3}$/.test(reason)) throw new Error('Episode page returned '+reason);
    if(reason.startsWith('Blocked by robots')) throw new Error('Episode page does not allow automated requests');
    throw new Error('Could not connect to the episode page');
  }
  const options=streams(await response.text());
  return {title,link:info.origin+info.path,provider:'AnimePahe',options,
    notice:options.length?'':'Episode page loaded, but no compatible player was found'};
}

export function streams(html:string) {
  const $ = load(html);
  const options = new Map<string,string>();
  $('[data-src], iframe[src], video[src], video source[src]').each((_,el)=>{
    const item = $(el);
    const url = item.attr('data-src') || item.attr('src') || '';
    if (!embed.test(url) && !directMedia(url)) return;
    const quality = item.attr('data-resolution')?.replace(/p$/,'');
    const audio = item.attr('data-audio');
    const label = [quality && quality+'p',audio].filter(Boolean).join(' · ');
    if (label || !options.has(url)) options.set(url,label || 'Default');
  });
  return Array.from(options,([url,label])=>({url,label})).sort((a,b)=>Number(directMedia(b.url))-Number(directMedia(a.url)));
}

async function directEpisode(title:string, year:number, episode:number, origin:string) {
  const result = await (await get('/api?m=search&q='+encodeURIComponent(title),origin)).json();
  const normalize = (s:string)=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const candidates:Series[] = result.data.filter((s:Series)=>typeof s.session==='string' && token.test(s.session) && (!year || !s.year || +s.year===year));
  const series = candidates.find(s=>normalize(s.title)===normalize(title));
  if (!series) return null;
  const releases = async (page:number) => (await get('/api?m=release&id='+series.session+'&sort=episode_asc&page='+page,origin)).json();
  let feed = await releases(1);
  const page = Math.ceil(episode / Number(feed.per_page || feed.data.length));
  if (page>1 && page<=feed.last_page) feed = await releases(page);
  const entry = feed.data.find((r:Release)=>Number(r.episode)===episode);
  if (!entry || typeof entry.session!=='string' || !token.test(entry.session)) return null;
  const path = '/play/'+series.session+'/'+entry.session;
  const link=origin+path;
  try {
    return await resolveEpisodeLink(link,series.title);
  } catch (error) {
    return {title:series.title,link,options:[],notice:error instanceof Error?error.message:'Episode page unavailable'};
  }
}

function directMedia(value:unknown):value is string {
  if(typeof value!=='string') return false;
  try {
    const url=new URL(value);
    return url.protocol==='https:' && !url.username && !url.password &&
      url.hostname.includes('.') && !/^[\d.]+$/.test(url.hostname) &&
      /\.(m3u8|mp4|webm)$/i.test(url.pathname);
  } catch { return false; }
}
const embed = /^https:\/\/kwik\.(?:si|cx)\/e\/[a-zA-Z0-9_-]+$/;
type Row = Record<string,unknown>;
function rows(value:unknown, keys:string[]):Row[] {
  const source = keys.includes('sources');
  const search = keys.includes('anime');
  const stage = source ? 'Player lookup' : search ? 'Title search' : 'Episode list';
  const isRow = (item:unknown):item is Row => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
    const row = item as Row;
    if (source) return ['iframe','iframeUrl','embed','embedUrl','kwik','url','src','m3u8','file','streamUrl','link'].some(k=>typeof row[k]==='string');
    return typeof row.session === 'string' && (search ? typeof row.title==='string' :
      row.episode != null || row.number != null);
  };
  let empty = false;
  function scan(item:unknown,depth:number):Row[] {
    if (!item || typeof item!=='object' || depth>5) return [];
    if (Array.isArray(item)) {
      if (!item.length) empty=true;
      return item.filter(isRow);
    }
    const obj = item as Row;
    if (obj.success===false || obj.status==='error' || obj.error) {
      throw new Error(stage+' failed at the provider');
    }
    if (isRow(obj)) return [obj];
    const fields = new Set([...keys,'data','results','items','response','payload',...Object.keys(obj)]);
    for (const field of fields) {
      const child = obj[field];
      if (!child || typeof child!=='object' || isRow(child)) continue;
      const found = scan(child,depth+1);
      if (found.length) return found;
    }
    return Object.values(obj).filter(isRow);
  }
  const found = scan(value,0);
  if (found.length || empty) return found;
  const fields = value && typeof value==='object' ? Object.keys(value).filter(k=>/^[a-zA-Z_]{1,24}$/.test(k)).slice(0,6).join(', ') : '';
  throw new Error(stage+' returned no recognizable list'+(fields?' (fields: '+fields+')':''));
}
export async function apiEpisode(base:string,pal:boolean,title:string,year:number,episode:number) {
  async function request(path:string,stage:string) {
    const response = await fetch(base.replace(/\/$/,'')+path,{
      signal:AbortSignal.timeout(8000), cache:'no-store', headers:{Accept:'application/json'}
    }).catch(()=>{throw new Error(stage+' timed out or could not connect');});
    if (!response.ok) throw new Error(stage+' returned HTTP '+response.status);
    const body = await response.json().catch(()=>{throw new Error(stage+' returned invalid JSON');});
    const code = Number(body?.status);
    if (body && typeof body==='object' && !Array.isArray(body) &&
        ((code >= 400 && code <= 599) || ('message' in body && 'status' in body &&
        Object.keys(body).every(k=>k==='message'||k==='status')))) {
      const message = typeof body.message === 'string' ? body.message : '';
      if (/no (?:results?|anime|episodes?) (?:were )?found/i.test(message)) return [];
      const reason = code === 429 ? 'rate limited' : code === 403 || code === 401 ? 'access denied' :
        code >= 500 ? 'provider unavailable' : 'provider error';
      const status = Number.isInteger(code) && code>=100 && code<=599 ? ' ('+code+')' : '';
      throw new Error(stage+': '+reason+status);
    }
    return body;
  }
  const search = await request((pal?'/search':'/api/search')+'?q='+encodeURIComponent(title),'Title search');
  const normalize = (v:unknown)=>String(v).toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const candidates = rows(search,['anime']).filter(r=>typeof r.session==='string' && token.test(r.session)
    && typeof r.title==='string' && (!year || !r.year || Number(r.year)===year));
  const series = candidates.find(r=>normalize(r.title)===normalize(title));
  if (!series) return null;
  const session = String(series.session);
  const releases = (page:number)=>request(pal?'/episodes?session='+session:
    '/api/'+session+'/releases?sort=episode_asc&page='+page,'Episode list');
  const first = await releases(1);
  const list = rows(first,['episodes','releases']);
  const matches = (r:Row)=>Number(r.episode ?? r.number)===episode;
  let entry = list.find(matches);
  const page = Math.ceil(episode/Number(first.per_page || first.data?.per_page || list.length));
  if (!entry && !pal && Number.isFinite(page) && page>1) {
    entry = rows(await releases(page),['episodes','releases']).find(matches);
  }
  if (!entry || typeof entry.session!=='string' || !token.test(entry.session)) return null;
  const ep = entry.session;
  const link = (pal?'https://animepahe.si':site)+'/play/'+session+'/'+ep;
  const result = {title:String(series.title),link,options:[] as {url:string;label:string}[],notice:''};
  try {
    const sources = await request(pal?'/sources?anime_session='+session+'&episode_session='+ep:
      '/api/play/'+session+'?episodeId='+ep+'&downloads=false','Player lookup');
    for (const source of rows(sources,['sources','streams'])) {
      const values = [source.m3u8,source.file,source.streamUrl,source.link,source.url,source.src,
        source.iframe,source.iframeUrl,source.embed,source.embedUrl,source.kwik];
      const media = values.find(directMedia);
      const frame = values.find((v):v is string=>typeof v==='string' && embed.test(v));
      const label = [source.quality || source.resolution,source.audio,source.fansub]
        .filter(v=>typeof v==='string'||typeof v==='number').join(' / ');
      for(const url of [media,frame]) {
        if(url && !result.options.some(o=>o.url===url)) result.options.push({url,label:label || 'Default'});
      }
    }
    result.options.sort((a,b)=>Number(directMedia(b.url))-Number(directMedia(a.url)));
    if (!result.options.length) result.notice='The API returned no compatible embedded player.';
  } catch (error) { result.notice = error instanceof Error ? error.message : 'Player lookup failed'; }
  return result;
}

export async function findEpisode(title:string,year:number,episode:number,alternative?:string) {
  const names=[...new Set([alternative,title].filter((name):name is string=>!!name))];
  const providers: [string,boolean][] = [];
  if (process.env.ANIMEPAHE_PAL_URL) providers.push([process.env.ANIMEPAHE_PAL_URL,true]);
  providers.push([process.env.ANIMEPAHE_API_URL || 'https://animepahe-api.vercel.app',false]);
  let fallback;
  let failure;
  for (const [base,pal] of providers) {
    try {
      let result;
      for(const name of names) {
        result=await apiEpisode(base,pal,name,year,episode);
        if(result) break;
      }
      if (result?.options.length) return result;
      if (result) fallback = result;
    } catch (error) { failure = error; }
  }
  if (fallback) {
    const options = await compliantFetch(fallback.link,{maxRetries:0,timeoutMs:5000})
      .then(r=>r.ok?r.text():'').then(streams).catch(()=>[]);
    if(options.length) return {...fallback,options,notice:''};
  }
  // Try the direct catalog when the hosted API is unavailable or has no match.
  const failures:string[]=[];
  for (const origin of [site,'https://animepahe.si']) {
    try {
      for(const name of names) {
        const result=await directEpisode(name,year,episode,origin);
        if(result?.options.length) return result;
        if(result) { fallback ??= result; break; }
      }
    } catch (error) {
      const reason=error instanceof Error && /^HTTP \d{3}$/.test(error.message)
        ? error.message : 'unavailable';
      failures.push(new URL(origin).hostname+' '+reason);
    }
  }
  if(fallback) return fallback;
  if (failures.length===2) {
    const reason=failure instanceof Error ? failure.message : 'No API match';
    throw new Error([reason,...failures].join(' / '));
  }
  return null;
}
