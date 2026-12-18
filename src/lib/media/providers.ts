import type { StoryItem } from '@/types/story';

const curated = new Map<string, number>([
  ['frieren-anime',52991], ['solo-leveling-anime',52299], ['tower-of-god-anime',40221],
  ['laid-back-camp-anime',34798], ['mushishi-anime',457], ['apothecary-diaries-anime',54492],
  ['spirited-away-movie',129], ['parasite-movie',496243], ['oldboy-movie',670],
  ['past-lives-movie',666277], ['a-silent-voice-movie',378064], ['look-back-movie',1244492],
]);

const curatedAnilist = new Map<string, number>([
  ['frieren-anime',154587], ['solo-leveling-anime',151807], ['tower-of-god-anime',115230],
  ['laid-back-camp-anime',98444], ['mushishi-anime',457], ['apothecary-diaries-anime',161645],
]);

export function anilistId(story: Pick<StoryItem,'id'|'mediaType'>) {
  if (story.mediaType !== 'anime') return null;
  const id = story.id.startsWith('anilist-anime-') ? Number(story.id.slice('anilist-anime-'.length)) : curatedAnilist.get(story.id);
  return id && Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function providerId(story: Pick<StoryItem,'id'|'mediaType'|'malId'>) {
  const prefix = story.mediaType === 'anime' ? 'jikan-anime-' : 'tmdb-' + story.mediaType + '-';
  const id = story.id.startsWith(prefix) ? Number(story.id.slice(prefix.length)) :
    curated.get(story.id) ?? (story.mediaType === 'anime' ? story.malId : undefined);
  return id && Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function embedUrl(type:string, id:number, season:number, episode:number, dub:boolean, alternate:boolean, seconds:number) {
  const path = type === 'movie' ? 'movie/' + id : type === 'tv' ? 'tv/' + id + '/' + season + '/' + episode :
    'anime/' + id + '/' + episode + (dub ? '/dub' : '/sub');
  if (alternate && type !== 'anime') return 'https://vidsrc.sh/embed/' + path;
  return 'https://vidlink.pro/' + path + '?primaryColor=f4a261&secondaryColor=a2a2a2&iconColor=f2ebe1&autoplay=false&fallback=true&startAt=' + seconds;
}

export function justPlayUrl(mal:number, episode:number, dub:boolean, pahe:boolean) {
  const params = new URLSearchParams({
    mal:String(mal), ep:String(episode), lang:dub && !pahe ? 'dub':'sub', autoplay:'0'
  });
  if (pahe) params.set('provider','pahe');
  return 'https://justplay.boo/embed/?'+params;
}

const BINGE_THEME_PARAMS: Record<
  'midnight-lamp' | 'warm-sepia' | 'sunlit-paper',
  { color: string; bg: string }
> = {
  'midnight-lamp': { color: 'e59a52', bg: '171310' },
  'warm-sepia': { color: 'e5a45b', bg: '1d1712' },
  'sunlit-paper': { color: 'b85d19', bg: '171310' },
};

export interface BingeApiOptions {
  theme?: 'midnight-lamp' | 'warm-sepia' | 'sunlit-paper';
  autoplay?: boolean;
  hideEpisodes?: boolean;
  hideNext?: boolean;
  autoNext?: boolean;
}

export function bingeApiUrl(
  type: string,
  id: number,
  season: number,
  episode: number,
  options?: BingeApiOptions
) {
  const path = type === 'movie' ? `movie/${id}` : `tv/${id}/${season}/${episode}`;
  const url = new URL(`https://bingeapi.st/embed/${path}`);
  const palette = BINGE_THEME_PARAMS[options?.theme ?? 'midnight-lamp'] ?? BINGE_THEME_PARAMS['midnight-lamp'];

  url.searchParams.set('autoplay', options?.autoplay ? '1' : '0');
  url.searchParams.set('color', palette.color);
  url.searchParams.set('bg', palette.bg);
  url.searchParams.set('title', '0');
  url.searchParams.set('pause_overlay', '0');
  url.searchParams.set('right_click', '0');

  if (type === 'tv') {
    if (options?.hideEpisodes !== false) url.searchParams.set('episodes', '0');
    if (options?.hideNext !== false) url.searchParams.set('next', '0');
    // Pokayori handles auto-next via postMessage `ended` events; disable duplicate internal countdown
    if (options?.autoNext === false || options?.hideNext !== false) {
      url.searchParams.set('autonext', '0');
    }
  }

  return url.toString();
}

export function cineSrcUrl(type:string, id:number, season:number, episode:number) {
  if (type === 'movie') return 'https://cinesrc.st/embed/movie/' + id;
  return 'https://cinesrc.st/embed/tv/' + id + '?s=' + season + '&e=' + episode;
}

export function vixSrcUrl(type:string, id:number, season:number, episode:number) {
  const path = type === 'movie' ? 'movie/' + id : 'tv/' + id + '/' + season + '/' + episode;
  return 'https://vixsrc.to/' + path + '?primaryColor=f4a261&autoplay=false';
}

export function vidNestUrl(anilist:number, episode:number, dub:boolean) {
  return 'https://vidnest.fun/anime/' + anilist + '/' + episode + '/' + (dub ? 'dub' : 'sub');
}

export function megaPlayUrl(episode:number, dub:boolean, mal?:number|null, ani?:number|null) {
  const lang = dub ? 'dub' : 'sub';
  if (mal) return 'https://megaplay.buzz/stream/mal/' + mal + '/' + episode + '/' + lang;
  if (ani) return 'https://megaplay.buzz/stream/ani/' + ani + '/' + episode + '/' + lang;
  return '';
}

export function aniXoUrl(anilist:number, episode:number, dub:boolean) {
  return 'https://anixo.buzz/embed/ani/' + anilist + '/' + episode + '/' + (dub ? 'dub' : 'sub');
}

export function megaVidUrl(mal:number, episode:number, dub:boolean) {
  return 'https://megavid.buzz/mal/' + mal + '/' + episode + '/' + (dub ? 'dub' : 'sub') + '?autoplay=false';
}
