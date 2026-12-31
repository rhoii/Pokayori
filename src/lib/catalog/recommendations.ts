import type { StoryItem } from '@/types/story';

function normalizeTitleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]+/g, ' ')
    .trim();
}

export function getContextualRecommendationHeading(story: StoryItem): string {
  if (story.title.length <= 34) {
    return `More like ${story.title}`;
  }
  switch (story.mediaType) {
    case 'movie':
      return 'Similar films';
    case 'tv':
      return 'Similar series';
    case 'anime':
      return 'More anime like this';
    case 'manhwa':
      return 'More manhwa to explore';
    case 'manga':
      return 'More manga like this';
    default:
      return 'You might also like';
  }
}

export function rankRecommendations(params: {
  story: StoryItem;
  providerRecs?: StoryItem[];
  candidates?: StoryItem[];
  excludeIds?: Set<string>;
  limit?: number;
}): StoryItem[] {
  const { story, providerRecs = [], candidates = [], excludeIds = new Set(), limit = 12 } = params;

  const providerRank = new Map<string, number>();
  providerRecs.forEach((r, index) => {
    if (!providerRank.has(r.id)) providerRank.set(r.id, index);
  });
  const sourceGenres = new Set(story.genres.map((g) => g.toLowerCase()));
  const sourceTags = new Set((story.tags ?? []).map((t) => t.toLowerCase()));
  const sourceMoods = new Set(story.moods);
  const sourceTitleKey = normalizeTitleKey(story.title);

  const seenIds = new Set<string>([story.id, ...excludeIds]);
  const seenTitles = new Set<string>([sourceTitleKey]);
  const uniquePool: StoryItem[] = [];

  for (const item of [...providerRecs, ...candidates]) {
    if (!item || seenIds.has(item.id)) continue;
    const titleKey = normalizeTitleKey(item.title);
    if (!titleKey || seenTitles.has(titleKey)) continue;
    seenIds.add(item.id);
    seenTitles.add(titleKey);
    uniquePool.push(item);
  }

  const scored = uniquePool.map((item) => {
    let score = 0;
    const pIndex = providerRank.get(item.id);
    const isProviderRec = pIndex !== undefined;

    // 1. Same media format
    if (item.mediaType === story.mediaType) score += 50;

    // 2. Provider-supplied recommendation (strong priority + preserve top community/TMDB order)
    if (isProviderRec) {
      score += 75 + Math.max(0, 16 - pIndex);
    }

    // 3. Shared genres (up to +30)
    let genreMatches = 0;
    for (const g of item.genres) {
      if (sourceGenres.has(g.toLowerCase())) genreMatches += 1;
    }
    score += Math.min(30, genreMatches * 10);

    // 4. Shared tags (up to +15)
    let tagMatches = 0;
    for (const t of item.tags ?? []) {
      if (sourceTags.has(t.toLowerCase())) tagMatches += 1;
    }
    score += Math.min(15, tagMatches * 5);

    // 5. Shared moods/collections (up to +16)
    let moodMatches = 0;
    for (const m of item.moods) {
      if (sourceMoods.has(m)) moodMatches += 1;
    }
    score += Math.min(16, moodMatches * 8);

    // 6. Shared creator
    const sameCreator = Boolean(
      (story.author && item.author && story.author === item.author) ||
        (story.director && item.director && story.director === item.director)
    );
    if (sameCreator) {
      score += 18;
    }

    // 7. Quality tie-breaker
    if (typeof item.rating === 'number') {
      score += item.rating * 0.5;
    }

    const thematicOverlap =
      genreMatches > 0 || tagMatches > 0 || moodMatches > 0 || isProviderRec || sameCreator;

    return { item, score, thematicOverlap };
  });

  scored.sort((a, b) => {
    if (a.thematicOverlap !== b.thematicOverlap) return a.thematicOverlap ? -1 : 1;
    return b.score - a.score;
  });

  const thematic = scored.filter(({ thematicOverlap }) => thematicOverlap);
  if (thematic.length >= Math.min(4, limit)) {
    return thematic.slice(0, limit).map(({ item }) => item);
  }

  return scored
    .filter(({ score, thematicOverlap }) => thematicOverlap || score >= 12)
    .slice(0, limit)
    .map(({ item }) => item);
}
