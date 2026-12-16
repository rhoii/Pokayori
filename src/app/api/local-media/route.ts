import {createReadStream} from 'node:fs';
import {realpath,stat} from 'node:fs/promises';
import path from 'node:path';
import {Readable} from 'node:stream';
import {parseRange} from '@/lib/media/localMedia';

export const runtime='nodejs';
const types={mp4:'video/mp4',webm:'video/webm',m4v:'video/mp4'} as const;
type Extension=keyof typeof types;
const mediaRoot=()=>path.resolve(process.cwd(),'media');

function within(root:string,file:string){
  const relative=path.relative(root,file);
  return !!relative && !relative.startsWith('..') && !path.isAbsolute(relative);
}
async function serve(request:Request,head:boolean) {
  if(process.env.ENABLE_LOCAL_MEDIA!=='1')
    return new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
  const params=new URL(request.url).searchParams;
  const story=params.get('story')||'';
  const episode=params.get('episode')||'';
  if(!/^[a-z0-9][a-z0-9-]{0,199}$/.test(story)||!/^[1-9]\d{0,3}$/.test(episode))
    return new Response(null,{status:400});
  for(const extension of Object.keys(types) as Extension[]) {
    try{
      const root=await realpath(mediaRoot());
      const file=await realpath(path.join(root,story,'episode-'+episode+'.'+extension));
      if(!within(root,file)) continue;
      const info=await stat(file);
      if(!info.isFile()||info.size===0) continue;
      const headers=new Headers({'Content-Type':types[extension],'Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'});
      const range=parseRange(request.headers.get('range'),info.size);
      if(range===null){
        headers.set('Content-Range','bytes */'+info.size);
        return new Response(null,{status:416,headers});
      }
      const {start,end}=range??{start:0,end:info.size-1};
      headers.set('Content-Length',String(end-start+1));
      if(range) headers.set('Content-Range','bytes '+start+'-'+end+'/'+info.size);
      const body=head?null:Readable.toWeb(createReadStream(file,{start,end})) as ReadableStream<Uint8Array>;
      return new Response(body,{status:range?206:200,headers});
    }catch(error){
      if((error as NodeJS.ErrnoException).code!=='ENOENT'&&(error as NodeJS.ErrnoException).code!=='ENOTDIR')
        return new Response(null,{status:500});
    }
  }
  return new Response(null,{status:404});
}
export async function HEAD(request:Request){return serve(request,true);}
export async function GET(request:Request){return serve(request,false);}
