import { compliantFetch } from './httpClient';

export type Match = { id: string; title: string; provider: string };
const normalize = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function episodes(html: string, query: string, provider: string): Match[] {
  const raw = html.match(/(?:var\s+)?ytInitialData\s*=\s*(\{.*?\});\s*<\/script>/s)?.[1];
  if (!raw) throw new Error('Channel unavailable');
  const data = JSON.parse(raw);
  const tabs = data.contents?.twoColumnBrowseResultsRenderer?.tabs;
  const tab = tabs?.find((item: {expandableTabRenderer?: {content?: unknown}}) => item.expandableTabRenderer?.content);
  if (!tab) throw new Error('Search unavailable');
  const results = new Map<string, Match>();
  JSON.stringify(tab.expandableTabRenderer.content, (key, video) => {
    if (key === 'videoRenderer') {
      const title = video.title?.runs?.map((r: {text:string}) => r.text).join('') ?? '';
      if (/^[\w-]{11}$/.test(video.videoId) && (' '+normalize(title)+' ').includes(' '+normalize(query)+' ')
        && /\b(?:episode|ep)\.?\s*\d+|[\u2013\u2014#-]\s*\d+|full (?:movie|season)/i.test(title)
        && !/recap|reaction|trailer|preview|teaser|#shorts|highlight|\bclip\b/i.test(title)) {
        results.set(video.videoId, { id: video.videoId, title, provider });
      }
    }
    return video;
  });
  return [...results.values()].sort((a,b) => a.title.localeCompare(b.title, 'en', {numeric:true}));
}

const get = (url: string) => compliantFetch(url, {maxRetries:0, timeoutMs:8000});

export async function channel(handle:string, provider:string, title:string) {
  const response = await get('https://www.youtube.com/@' + handle + '/search?query=' + encodeURIComponent(title) + '&hl=en');
  if (!response.ok) throw new Error('Channel unavailable');
  return episodes(await response.text(), title, provider);
}

export async function films(title:string, year:string): Promise<Match[]> {
  const q = 'collection:feature_films AND title:"' + normalize(title) + '"' + (year ? ' AND year:' + year : '');
  const response = await get('https://archive.org/advancedsearch.php?output=json&fl[]=identifier&fl[]=title&rows=10&q=' + encodeURIComponent(q));
  if (!response.ok) throw new Error('Archive unavailable');
  const docs = (await response.json()).response.docs;
  return docs.filter((doc:{identifier:string;title:string}) =>
    /^[\w.-]+$/.test(doc.identifier) && normalize(doc.title) === normalize(title)
  ).map((doc:{identifier:string;title:string}) => ({id:doc.identifier,title:doc.title,provider:'Internet Archive'}));
}



