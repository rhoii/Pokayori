import { channel, films } from '@/lib/scraper/playback';
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const title = params.get('title')?.trim() ?? '';
  const year = params.get('year') ?? '';
  if (!/[\p{L}\p{N}]/u.test(title) || title.length > 200 || (year && !/^\d{4}$/.test(year))) {
    return Response.json({error:'Invalid title, year or ID'}, {status:400});
  }
  const jobs:Promise<{title:string;provider:string;id:string;url?:string}[]>[] =
    params.get('type')==='movie' ? [films(title,year)] : [
      channel('AniOneAsia','Ani-One Asia',title)
    ];

  const results = await Promise.allSettled(jobs);
  const matches = results.flatMap(r => r.status === 'fulfilled' ? r.value : []);
  const unavailable = results.some(r => r.status === 'rejected');
  return Response.json({matches, unavailable}, {headers:{'Cache-Control': unavailable ? 'no-store' : 'private, max-age=900'}});
}

