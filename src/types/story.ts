export type MediaType = 'movie' | 'tv' | 'anime' | 'manga' | 'manhwa';

export type MoodTag =
  | 'rainy-comfort'
  | 'late-night-thriller'
  | 'warm-slice-of-life'
  | 'slow-burn-cinema'
  | 'bittersweet-beauty'
  | 'grand-adventure';

export const MOOD_META: Record<
  MoodTag,
  { label: string; shortLabel: string; description: string }
> = {
  'rainy-comfort': {
    label: 'Rainy Afternoon Comfort',
    shortLabel: 'Rainy Comfort',
    description: 'Gentle worlds and warmhearted stories for slow, cloudy afternoons.',
  },
  'late-night-thriller': {
    label: '2 AM Plot Twists',
    shortLabel: '2 AM Thrillers',
    description: 'Gripping mysteries and psychological twists impossible to put down.',
  },
  'warm-slice-of-life': {
    label: 'Warm Slice-of-Life',
    shortLabel: 'Slice-of-Life',
    description: 'Quiet everyday magic, friendships, and small joys.',
  },
  'slow-burn-cinema': {
    label: 'Slow-Burn Cinema',
    shortLabel: 'Slow-Burn',
    description: 'Atmospheric, deeply crafted storytelling that lingers long after.',
  },
  'bittersweet-beauty': {
    label: 'Bittersweet Beauty',
    shortLabel: 'Bittersweet',
    description: 'Tender, emotionally resonant stories that leave a soft ache.',
  },
  'grand-adventure': {
    label: 'Grand Adventure',
    shortLabel: 'Adventure',
    description: 'Sweeping journeys, rich lore, and unforgettable quests.',
  },
};

export type StoryReleaseStatus = 'completed' | 'ongoing' | 'upcoming' | 'hiatus' | 'cancelled' | 'unknown';

export interface CastMember {
  name: string;
  character?: string | null;
  photo?: string | null;
}

export interface ExternalLink {
  label: string;
  url: string;
  kind: 'watch' | 'read' | 'info';
}

export interface StoryItem {
  animeFormat?: string | null;
  animeSeasonNumber?: number | null;
  animeSeasonConflict?: boolean;
  malId?: number | null;
  id: string;
  slug: string;
  title: string;
  nativeTitle: string | null;
  alternativeTitles?: string[];
  mediaType: MediaType;
  year: number | null;
  releaseDate?: string | null;
  status: StoryReleaseStatus;
  rating: number | null; // 0-10 scale
  voteCount?: number | null;
  popularity?: number | null;
  coverImage: string | null;
  coverFallbackImage?: string | null;
  bannerImage: string | null;
  synopsis: string;
  genres: string[];
  tags?: string[];
  moods: MoodTag[];
  totalUnits: number | null;
  unitLabel: 'min' | 'eps' | 'ch';
  franchiseId: string | null;
  externalLinks: ExternalLink[];
  source: 'curated' | 'anilist' | 'tmdb' | 'jikan' | 'web';
  // Movies & TV Series metadata
  director?: string | null;
  cast?: string[];
  castMembers?: CastMember[];
  runtimeMinutes?: number | null;
  // Manga & Manhwa metadata
  author?: string | null;
  artist?: string | null;
  latestChapter?: string | null;
  originalLanguage?: string | null;
  sourceFormat?: string | null;
  // Attribution & scraper metadata
  sourceUrl?: string | null;
  sourceName?: string | null;
  lastScrapedAt?: string | null;
}

export interface StoryBridge {
  id: string;
  fromStoryId: string;
  toStoryId: string;
  fromCheckpoint: string;
  toCheckpoint: string;
  note: string;
}

export interface StoryRelation {
  animeFormat?: string | null;
  animeSeasonNumber?: number | null;
  animeSeasonConflict?: boolean;
  sourceFormat?: string | null;
  id: string;
  title: string;
  relationType: 'PREQUEL' | 'SEQUEL' | 'SIDE_STORY' | 'PARENT' | 'SPIN_OFF' | 'ADAPTATION' | 'SOURCE' | 'OTHER';
  relationLabel: string;
  mediaType: MediaType;
  year: number | null;
  coverImage: string | null;
  totalUnits: number | null;
  unitLabel: 'min' | 'eps' | 'ch';
}

export interface LiveAnimeCheckpoint {
  seasonNumber: number | null;
  partNumber: number | null;
  isMovie: boolean;
  rawLabel: string | null;
  seasonLabel: string;
  volume: number | null;
  endsAtChapter: number;
  continueChapter: number;
  unit?: 'chapter' | 'volume';
  endsAtVolume?: number | null;
  continueVolume?: number | null;
}

export interface StoryDetailPayload {
  readingAdaptations?: ReadingAdaptation[];
  animeSeasons?: AnimeSeasonEntry[];
  liveCheckpoints?: LiveAnimeCheckpoint[];
  story: StoryItem;
  siblings: StoryItem[];
  bridges: Array<StoryBridge & { targetStory: StoryItem }>;
  recommendations: StoryItem[];
  relations?: StoryRelation[];
}

export interface ReadingAdaptation {
  targetId: string;
  targetTitle: string;
  targetCover: string | null;
  fromCheckpoint?: string | null;
  toCheckpoint?: string | null;
}

export interface AnimeSeasonEntry {
  id: string;
  title: string;
  coverImage: string | null;
  format: string | null;
  season: number | null;
  part: number | null;
  group: 'season' | 'special' | 'movie' | 'ova' | 'spin-off' | 'short' | 'unknown';
}

export type ShelfStatus = 'in_progress' | 'plan_to' | 'completed' | 'paused' | 'dropped';

export interface ShelfEntry {
  storyId: string;
  title: string;
  mediaType: MediaType;
  /** Display format from the shared catalog classification, when known. */
  displayCategory?: MediaType | 'donghua';
  coverImage: string | null;
  unitLabel: 'min' | 'eps' | 'ch';
  totalUnits: number | null;
  progress: number;
  finalTotal?: boolean;
  status: ShelfStatus;
  rating: number | null; // 1-5 cozy rating
  note: string;
  customListIds: string[];
  continueDismissed?: boolean;
  updatedAt: string;
}

export interface CustomList {
  id: string;
  name: string;
  createdAt: string;
}

