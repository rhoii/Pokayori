const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
async function request(path:string) {
  const response = await fetch('https://api.mangadex.org/' + path, {
    headers:{'User-Agent':'Pokayori/1.0'},signal:AbortSignal.timeout(9000), cache:'no-store'
  });
  if (!response.ok) throw new Error();
  return response.json();
}
type Series = {id:string;attributes:{title:Record<string,string>;altTitles:Record<string,string>[]}};
type Entry = {id:string;attributes:{chapter:string;title:string;externalUrl?:string;pages:number}};

export async function GET(req:Request) {
  const params = new URL(req.url).searchParams;
  const title = params.get('title')?.trim();
  const chapter = params.get('chapter');
  const offset = Number(params.get('offset'));
  const invalid = () => Response.json({error:'Invalid request'},{status:400});
  try {
    if (chapter) {
      if (!uuid.test(chapter)) return invalid();
      const result = await request('at-home/server/'+chapter+'?forcePort443=true');
      const base = new URL(result.baseUrl);
      if (base.protocol !== 'https:' || !base.hostname.endsWith('.mangadex.network') && !base.hostname.endsWith('.mangadex.org')) throw new Error();
      const pages = result.chapter.data.map((file:string) => base.origin+'/data/'+encodeURIComponent(result.chapter.hash)+'/'+encodeURIComponent(file));
      if (!pages.length) throw new Error();
      return Response.json({pages});
    }
    if (!title || title.length > 200 || !Number.isInteger(offset) || offset < 0 || offset > 9900) return invalid();
    const series = await request('manga?limit=10&title='+encodeURIComponent(title));
    const match = series.data.find((s:Series) => [s.attributes.title,...s.attributes.altTitles].some(group =>
      Object.values(group).some(t => t.toLowerCase() === title.toLowerCase())));
    if (!match) return Response.json({list:[],more:false});
    const feed = await request('manga/'+match.id+'/feed?translatedLanguage[]=en&order[chapter]=asc&limit=100&offset='+offset);
    const list = feed.data.filter((c:Entry) => !c.attributes.externalUrl && c.attributes.pages > 0)
      .map((c:Entry) => ({id:c.id,label:['Ch. '+(c.attributes.chapter ?? 'Special'),c.attributes.title].filter(Boolean).join(' · ')}));
    return Response.json({list,more:offset+100 < Math.min(feed.total,10000)});
  } catch {
    return Response.json({error:'MangaDex unavailable'},{status:502});
  }
}
