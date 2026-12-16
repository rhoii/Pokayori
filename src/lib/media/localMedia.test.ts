// @vitest-environment node
import {afterAll,beforeAll,expect,it} from 'vitest';
import {mkdir,writeFile,unlink,rmdir} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {GET,HEAD} from '@/app/api/local-media/route';
import {parseRange} from './localMedia';

const id='test-'+randomUUID();
const folder=path.join(process.cwd(),'media',id);
const file=path.join(folder,'episode-2.mp4');
const url='http://localhost/api/local-media?story='+id+'&episode=2';
const prevLocalMediaEnv=process.env.ENABLE_LOCAL_MEDIA;
beforeAll(async()=>{
  process.env.ENABLE_LOCAL_MEDIA='1';
  await mkdir(folder,{recursive:true});
  await writeFile(file,Buffer.from('0123456789'));
});
afterAll(async()=>{
  if(prevLocalMediaEnv===undefined) delete process.env.ENABLE_LOCAL_MEDIA;
  else process.env.ENABLE_LOCAL_MEDIA=prevLocalMediaEnv;
  await unlink(file);
  await rmdir(folder);
});
it('blocks public access when ENABLE_LOCAL_MEDIA is not enabled',async()=>{
  delete process.env.ENABLE_LOCAL_MEDIA;
  expect((await HEAD(new Request(url,{method:'HEAD'}))).status).toBe(404);
  expect((await GET(new Request(url))).status).toBe(404);
  process.env.ENABLE_LOCAL_MEDIA='1';
});
it('returns media metadata and supports seeking using byte ranges',async()=>{
  const head=await HEAD(new Request(url,{method:'HEAD'}));
  expect(head.status).toBe(200);
  expect(head.headers.get('content-type')).toBe('video/mp4');
  expect(head.headers.get('content-length')).toBe('10');
  const res=await GET(new Request(url,{headers:{Range:'bytes=2-5'}}));
  expect(res.status).toBe(206);
  expect(res.headers.get('content-range')).toBe('bytes 2-5/10');
  expect(await res.text()).toBe('2345');
});
it('rejects invalid ranges and unknown episodes',async()=>{
  expect((await GET(new Request(url,{headers:{Range:'bytes=10-'}}))).status).toBe(416);
  expect((await HEAD(new Request(url.replace('episode=2','episode=3'),{method:'HEAD'}))).status).toBe(404);
  expect((await HEAD(new Request('http://localhost/api/local-media?story=../data&episode=2'))).status).toBe(400);
  expect(parseRange('bytes=-3',10)).toEqual({start:7,end:9});
  expect(parseRange('bytes=0-1,4-5',10)).toBeNull();
});
