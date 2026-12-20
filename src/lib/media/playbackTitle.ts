export function playbackTitle(title: string, kind?: 'tv' | 'anime' | 'chapter', number?: string | number | null, season?: number): string {
  const value = number == null ? '' : String(number).trim();
  let part = '';
  if (kind === 'tv' && value && season && season > 0) {
    part = `S${String(season).padStart(2, '0')}E${value.padStart(2, '0')}`;
  } else if (kind && value) {
    part = `${kind === 'chapter' ? 'Chapter' : 'Episode'} ${value}`;
  }
  return [title, part, 'Pokayori'].filter(Boolean).join(' · ');
}
