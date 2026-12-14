/**
 * Extracts a safe 11-character YouTube video ID from a raw ID or full YouTube URL
 * (youtube.com/watch?v=..., youtu.be/..., youtube.com/embed/...).
 */
export function extractYouTubeId(input: string | null | undefined): string | null {
  if (!input) return null;
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'embed' || parts[0] === 'shorts') && parts[1]) {
        return /^[a-zA-Z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

const CURATED_TRAILER_IDS: Record<string, string> = {
  'frieren-anime': 'Iwr1aLEDpe4',
  'solo-leveling-anime': 'YvGSK8mIlt8',
  'spirited-away-movie': 'ByXuk9QqQkk',
  'look-back-movie': 'gH1M2l6r4pY',
  'a-silent-voice-movie': 'nfK6UgLra7g',
  'parasite-movie': '5xH0HfJHsaY',
  'past-lives-movie': 'kA244xewjcI',
  'oldboy-movie': '2HkjrJ6IK5E',
  'tower-of-god-anime': 'RNyClma6awo',
  'laid-back-camp-anime': '2lJ4L3y4t4o',
  'mushishi-anime': 'p6G6X2x5H1o',
  'apothecary-diaries-anime': 'XYNGkSvFT8c',
};

const ANILIST_TRAILER_QUERY = `
query ($id: Int) {
  Media(id: $id) {
    trailer { id site }
  }
}
`;

export async function getOfficialTrailerId(storyId: string): Promise<string | null> {
  if (CURATED_TRAILER_IDS[storyId]) {
    return CURATED_TRAILER_IDS[storyId];
  }

  if (process.env.VITEST) return null;

  // Dynamic AniList story (anilist-anime-12345)
  const aniMatch = storyId.match(/^anilist-anime-(\d+)$/);
  if (aniMatch) {
    try {
      const res = await fetch('https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: ANILIST_TRAILER_QUERY,
          variables: { id: Number.parseInt(aniMatch[1], 10) },
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          data?: { Media?: { trailer?: { id?: string; site?: string } | null } };
        };
        const tr = json.data?.Media?.trailer;
        if (tr?.site === 'youtube' && tr.id) {
          return extractYouTubeId(tr.id);
        }
      }
    } catch {
      return null;
    }
  }

  // Dynamic TMDB movie/tv (tmdb-movie-123 or tmdb-tv-123)
  const tmdbMatch = storyId.match(/^tmdb-(movie|tv)-(\d+)$/);
  const apiKey = process.env.TMDB_API_KEY;
  if (tmdbMatch && apiKey) {
    try {
      const res = await fetch(
        `https://api.themoviedb.org/3/${tmdbMatch[1]}/${tmdbMatch[2]}/videos?api_key=${encodeURIComponent(apiKey)}`
      );
      if (res.ok) {
        const json = (await res.json()) as {
          results?: Array<{ site: string; type: string; key: string }>;
        };
        const trailer =
          json.results?.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ??
          json.results?.find((v) => v.site === 'YouTube');
        if (trailer?.key) return extractYouTubeId(trailer.key);
      }
    } catch {
      return null;
    }
  }

  return null;
}
