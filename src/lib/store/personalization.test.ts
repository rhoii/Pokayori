import { beforeEach, describe, expect, it } from 'vitest';
import { CURATED_STORIES } from '@/data/curatedCatalog';
import {
  buildPersonalizedRecommendations,
  clearViewHistory,
  dismissRecommendation,
  getDismissedIds,
  getFavoriteIds,
  getViewHistory,
  pickSurpriseStory,
  recordStoryView,
  toggleFavoriteStory,
} from './personalization';

describe('Phase 7 — Personalization, History, Favorites & Surprise Me', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('records, deduplicates, and clears viewing/reading history', () => {
    const first = CURATED_STORIES[0];
    const second = CURATED_STORIES[1];
    recordStoryView(first);
    recordStoryView(second);
    recordStoryView(first); // moves to front without duplicating

    const history = getViewHistory();
    expect(history).toHaveLength(2);
    expect(history[0].storyId).toBe(first.id);
    expect(history[1].storyId).toBe(second.id);

    clearViewHistory();
    expect(getViewHistory()).toHaveLength(0);
  });

  it('toggles favorites and persists dismissed recommendations', () => {
    const story = CURATED_STORIES[0];
    expect(toggleFavoriteStory(story.id).isFavorite).toBe(true);
    expect(getFavoriteIds().has(story.id)).toBe(true);
    expect(toggleFavoriteStory(story.id).isFavorite).toBe(false);
    expect(getFavoriteIds().has(story.id)).toBe(false);

    dismissRecommendation(story.id);
    expect(getDismissedIds().has(story.id)).toBe(true);
  });

  it('builds personalized recommendations excluding dismissed/seed items and picks Surprise Me titles', () => {
    const seed = CURATED_STORIES[0];
    const history = recordStoryView(seed);
    const firstRec = buildPersonalizedRecommendations(CURATED_STORIES, history, new Set(), 4);
    expect(firstRec.seed?.storyId).toBe(seed.id);
    expect(firstRec.items.length).toBeGreaterThan(0);
    expect(firstRec.items.some((s) => s.id === seed.id)).toBe(false);

    const dismissed = dismissRecommendation(firstRec.items[0].id);
    const secondRec = buildPersonalizedRecommendations(CURATED_STORIES, history, dismissed, 4);
    expect(secondRec.items.some((s) => s.id === firstRec.items[0].id)).toBe(false);

    const surprise = pickSurpriseStory(CURATED_STORIES);
    expect(surprise).not.toBeNull();
  });
});
