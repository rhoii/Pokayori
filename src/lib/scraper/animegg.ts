// Adapted from Yorumi backend/src/scraper/animegg.ts. See THIRD_PARTY_NOTICES.txt.
import {load} from 'cheerio';
import {compliantFetch} from './httpClient';

const base='https://www.animegg.org';
const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const aliases:Record<string,string>={
  'frierenbeyondjourneysend':'Sousou no Frieren',
  sololeveling:'Ore dake Level Up na Ken',
  theapothecarydiaries:'Kusuriya no Hitorigoto',
  laidbackcamp:'Yuru Camp',
  towerofgod:'Kami no Tou'
};

async function html(path:string) {
  const res=await compliantFetch(base+path,{maxRetries:0,timeoutMs:4000});
  if(!res.ok) throw new Error('AnimeGG HTTP '+res.status);
  return res.text();
}

export function variants(body:string,audio:string) {
  const raw=body.match(/var\s+videoSources\s*=\s*(\[[\s\S]*?\])\s*;/)?.[1];
  if(!raw) return [];
  const data=JSON.parse(raw.replace(/([{,]\s*)(\w+)\s*:/g,'$1"$2":')
    .replace(/:\s*'([^']*)'/g,(_,v)=>':'+JSON.stringify(v)).replace(/,\s*([}\]])/g,'$1'));
  const options:{url:string;label:string}[]=[];
  for(const source of data) {
    if(typeof source?.file!=='string') continue;
    try {
      const url=new URL(source.file,base);
      if(url.protocol!=='https:' || url.username || url.password || !url.hostname.includes('.') || /^[\d.]+$/.test(url.hostname)) continue;
      options.push({url:url.href,label:audio+' / '+String(source.label||'Auto')});
    } catch { continue; }
  }
  return options;
}

export async function animeGG(title:string,episode:number,alternative?:string) {
  const names=[...new Set([title,aliases[normalize(title)],alternative].filter((s):s is string=>!!s))];
  let slug='';
  for(const name of names.slice(0,3)) {
    const $=load(await html('/search/?q='+encodeURIComponent(name)));
    const slugs=$('a[href^="/series/"]').toArray().map(el=>$(el).attr('href')!.split('/')[2])
      .filter(s=>/^[a-z0-9-]+$/i.test(s));
    slug=slugs.find(s=>names.some(n=>normalize(n)===normalize(s)))||'';
    if(slug) break;
  }
  if(!slug) return null;
  const path='/'+slug+'-episode-'+episode;
  const $=load(await html(path));
  const options=[];
  for(const el of $('[data-id][data-version]').toArray().slice(0,4)) {
    const id=$(el).attr('data-id')||'';
    const audio=$(el).attr('data-version')||'';
    if(!/^[\w-]+$/.test(id)||!/^(subbed|dubbed)$/i.test(audio)) continue;
    try { options.push(...variants(await html('/embed/'+id),audio)); } catch { continue; }
  }
  if(!options.length) return null;
  return {title,provider:'AnimeGG',link:base+path,options};
}
