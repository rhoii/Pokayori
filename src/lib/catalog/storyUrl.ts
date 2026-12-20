type StoryAddress = { id: string; title: string };

/** Keep the provider ID internal while retaining a stable, unambiguous public URL. */
export function storyPath(story: StoryAddress): string {
  const tmdb = /^tmdb-(movie|tv)-(\d+)$/.exec(story.id);
  if (!tmdb) return '/story/' + encodeURIComponent(story.id);
  const title = story.title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 100).replace(/-$/g, '');
  return '/story/' + encodeURIComponent(`${title || 'story'}-${tmdb[1]}-${tmdb[2]}`);
}

export function storyRouteId(segment: string): string {
  const match = /^.+-(movie|tv)-(\d+)$/.exec(segment);
  return match ? `tmdb-${match[1]}-${match[2]}` : segment;
}
