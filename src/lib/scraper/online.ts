type Option = {url:string;label:string;hls?:boolean;tracks?:{src:string;label:string}[]};
type RequestInfo={title:string;year:number;episode:number;mal?:number;alternative?:string};
function mediaURL(value:unknown):URL|null{
  if(typeof value!=='string') return null;
  try {
    const url=new URL(value);
    if(url.protocol!=='https:'||url.username||url.password||!url.hostname.includes('.')||/^[\d.]+$/.test(url.hostname)) return null;
    return url;
  } catch {return null;}
}
export async function resolveOnlineEpisode(input:RequestInfo,endpoint=process.env.ONLINE_ANIME_API_URL){
  if(!endpoint) return null;
  const api=mediaURL(endpoint);
  if(!api) throw new Error('Online API URL must be HTTPS');
  api.searchParams.set('title',input.title);
  api.searchParams.set('year',String(input.year));
  api.searchParams.set('episode',String(input.episode));
  if(input.mal) api.searchParams.set('mal',String(input.mal));
  if(input.alternative) api.searchParams.set('alternative',input.alternative);
  const response=await fetch(api,{signal:AbortSignal.timeout(12000),cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});
  if(!response.ok) throw new Error('Online API returned HTTP '+response.status);
  const data=await response.json();
  const options:Option[]=[];
  for(const item of (Array.isArray(data?.options)?data.options:[]).slice(0,30)){
    const url=mediaURL(item?.url);
    if(!url) continue;
    const hls=item.hls===true||/\.m3u8$/i.test(url.pathname);
    if(!hls&&!/\.(mp4|webm|m4v)$/i.test(url.pathname)) continue;
    const tracks=(Array.isArray(item.tracks)?item.tracks:[]).flatMap((track:{src?:unknown;label?:unknown})=>{
      const src=mediaURL(track?.src);
      return src&&/\.vtt$/i.test(src.pathname)?[{src:src.href,label:String(track.label||'Subtitles').slice(0,80)}]:[];
    });
    options.push({url:url.href,label:String(item.label||'Auto').slice(0,80),hls,tracks});
  }
  if(!options.length) return null;
  return {title:input.title,provider:'Online API',options};
}
