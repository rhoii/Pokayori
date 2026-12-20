export type PlaybackState =
  | 'resolving'
  | 'connecting'
  | 'loading'
  | 'ready'
  | 'playing'
  | 'paused'
  | 'buffering'
  | 'recovering'
  | 'failed'
  | 'completed';

export interface SubStylePrefs {
  position: number; // % from bottom (2..40)
  size: number; // px (12..40)
  bold: boolean;
  bgOpacity: number; // % (0..100)
}

export interface PlayerPreferences {
  volume: number; // 0..1
  muted: boolean;
  speed: number; // 0.5..2
  skipStep: number; // 5 | 10 | 15 | 30
  autoNext: boolean;
  autoplay: boolean;
  autoSkip: boolean;
  externalFrameXtv: boolean;
  bingebangNativeEpisodes: boolean;
  bingebangManagedEpisodes: boolean;
  theaterMode: boolean;
  episodeLayout: 'below' | 'beside';
  subStyle: SubStylePrefs;
}

const PREFS_KEY = 'pokayori:player:prefs:v1';

export const DEFAULT_SUB_STYLE: SubStylePrefs = {
  position: 10,
  size: 18,
  bold: false,
  bgOpacity: 50,
};

export const DEFAULT_PLAYER_PREFS: PlayerPreferences = {
  volume: 0.85,
  muted: false,
  speed: 1,
  skipStep: 10,
  autoNext: true,
  autoplay: false,
  autoSkip: false,
  externalFrameXtv: false,
  bingebangNativeEpisodes: true,
  bingebangManagedEpisodes: false,
  theaterMode: false,
  episodeLayout: 'beside',
  subStyle: DEFAULT_SUB_STYLE,
};

const VALID_SKIP_STEPS = [5, 10, 15, 30];
const VALID_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function loadPlayerPrefs(): PlayerPreferences {
  if (typeof window === 'undefined') return DEFAULT_PLAYER_PREFS;
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<PlayerPreferences>) : {};

    // Migrate legacy individual keys seamlessly when v1 prefs aren't saved yet
    const legacySkip = Number(localStorage.getItem('pokayori:player:skipStep'));
    const legacyAutoSkip = localStorage.getItem('pokayori:player:autoSkip') === '1';
    const legacySubRaw = localStorage.getItem('pokayori:player:subStyle');
    const legacySub = legacySubRaw ? (JSON.parse(legacySubRaw) as Partial<SubStylePrefs>) : {};
    const subSource = parsed.subStyle ?? legacySub;

    const volume =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? clamp(parsed.volume, 0, 1)
        : DEFAULT_PLAYER_PREFS.volume;
    const speed =
      typeof parsed.speed === 'number' && VALID_SPEEDS.includes(parsed.speed)
        ? parsed.speed
        : DEFAULT_PLAYER_PREFS.speed;
    const rawSkip =
      typeof parsed.skipStep === 'number' ? parsed.skipStep : legacySkip;
    const skipStep = VALID_SKIP_STEPS.includes(rawSkip)
      ? rawSkip
      : DEFAULT_PLAYER_PREFS.skipStep;

    const subStyle: SubStylePrefs = {
      position:
        typeof subSource.position === 'number' && Number.isFinite(subSource.position)
          ? Math.round(clamp(subSource.position, 2, 40))
          : DEFAULT_SUB_STYLE.position,
      size:
        typeof subSource.size === 'number' && Number.isFinite(subSource.size)
          ? Math.round(clamp(subSource.size, 12, 40))
          : DEFAULT_SUB_STYLE.size,
      bold: typeof subSource.bold === 'boolean' ? subSource.bold : DEFAULT_SUB_STYLE.bold,
      bgOpacity:
        typeof subSource.bgOpacity === 'number' && Number.isFinite(subSource.bgOpacity)
          ? Math.round(clamp(subSource.bgOpacity, 0, 100))
          : DEFAULT_SUB_STYLE.bgOpacity,
    };

    return {
      volume,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_PLAYER_PREFS.muted,
      speed,
      skipStep,
      autoNext: typeof parsed.autoNext === 'boolean' ? parsed.autoNext : DEFAULT_PLAYER_PREFS.autoNext,
      externalFrameXtv: parsed.externalFrameXtv === true,
      bingebangNativeEpisodes: parsed.bingebangManagedEpisodes !== true,
      bingebangManagedEpisodes: parsed.bingebangManagedEpisodes === true,
      autoplay: typeof parsed.autoplay === 'boolean' ? parsed.autoplay : DEFAULT_PLAYER_PREFS.autoplay,
      autoSkip:
        typeof parsed.autoSkip === 'boolean'
          ? parsed.autoSkip
          : raw
            ? DEFAULT_PLAYER_PREFS.autoSkip
            : legacyAutoSkip,
      theaterMode:
        typeof parsed.theaterMode === 'boolean'
          ? parsed.theaterMode
          : DEFAULT_PLAYER_PREFS.theaterMode,
      episodeLayout: parsed.episodeLayout === 'below' ? 'below' : 'beside',
      subStyle,
    };
  } catch {
    return DEFAULT_PLAYER_PREFS;
  }
}

export function savePlayerPrefs(patch: Partial<PlayerPreferences>): PlayerPreferences {
  const current = loadPlayerPrefs();
  const next: PlayerPreferences = {
    ...current,
    ...patch,
    subStyle: patch.subStyle ? { ...current.subStyle, ...patch.subStyle } : current.subStyle,
  };
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota/private mode errors
    }
  }
  return next;
}

export function resetPlayerPrefs(): PlayerPreferences {
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(DEFAULT_PLAYER_PREFS));
      localStorage.removeItem('pokayori:player:skipStep');
      localStorage.removeItem('pokayori:player:autoSkip');
      localStorage.removeItem('pokayori:player:subStyle');
    } catch {
      // Ignore storage errors
    }
  }
  return DEFAULT_PLAYER_PREFS;
}

export function readBookmarkSeconds(key: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function clearBookmarkSeconds(key: string): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Creates a throttled bookmark writer (at most once every 5s or >= 5s jump)
 * to avoid hammering localStorage on every timeupdate frame.
 */
export function createBookmarkWriter(key: string, minDeltaSeconds = 5) {
  let lastSavedSec = -1;
  return (currentTime: number) => {
    if (typeof window === 'undefined' || !Number.isFinite(currentTime) || currentTime <= 0) return;
    const sec = Math.floor(currentTime);
    if (lastSavedSec >= 0 && Math.abs(sec - lastSavedSec) < minDeltaSeconds) return;
    lastSavedSec = sec;
    try {
      localStorage.setItem(key, String(sec));
    } catch {
      // Ignore storage errors
    }
  };
}

export function formatPlaybackTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
