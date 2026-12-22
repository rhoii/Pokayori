export const SITE = 'https://pokayori.vercel.app';
export const FORMATS = ['all', 'movie', 'tv', 'anime', 'donghua', 'manga', 'manhwa'] as const;
export type Format = typeof FORMATS[number];
export type Story = {
  id: string;
  title: string;
  mediaType: string;
  coverImage: string | null;
  year: number | null;
  rating: number | null;
  synopsis: string;
  genres: string[];
};

export function storyUrl(id: string) {
  return SITE + '/story/' + encodeURIComponent(id) + '?open=1';
}

export async function getCatalog(query: string, format: Format, signal: AbortSignal) {
  const params = new URLSearchParams({ q: query, media: format, page: '1', perPage: '20' });
  const response = await fetch(SITE + '/api/catalog?' + params.toString(), { signal });
  if (!response.ok) throw new Error('Could not load the catalog.');
  const data = await response.json() as { items?: Story[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function getStory(id: string, signal: AbortSignal): Promise<Story> {
  const response = await fetch(SITE + '/api/story/' + encodeURIComponent(id), { signal });
  if (!response.ok) throw new Error('Could not load this story.');
  const data = await response.json() as { story: Story };
  if (!data.story?.id) throw new Error('Story unavailable.');
  return data.story;
}
