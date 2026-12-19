export type ReaderMode = 'vertical' | 'single' | 'double';
export type ReadingDirection = 'rtl' | 'ltr';
export type ReaderWidth = 'compact' | 'standard' | 'wide' | 'full';
export type ReaderQuality = 'original' | 'data-saver';
export type ReaderBackground = 'theme' | 'espresso' | 'obsidian' | 'sepia' | 'paper';
export type AutoScrollSpeed = 0 | 1 | 2 | 3;

export interface ReaderPrefs {
  mode: ReaderMode | null; // null = adapt to mediaType (vertical for manhwa, single for manga)
  direction: ReadingDirection | null; // null = adapt to mediaType (rtl for manga, ltr for manhwa)
  width: ReaderWidth;
  quality: ReaderQuality;
  background: ReaderBackground;
  autoScroll: AutoScrollSpeed;
  autoHideChrome: boolean;
  fit: 'width' | 'screen';
  spacing: 'none' | 'small' | 'comfortable';
  showProgress: boolean;
}

const PREFS_KEY = 'pokayori:reader:prefs:v1';
const LEGACY_WIDTH_KEY = 'pokayori:reader:width';
const LEGACY_LAYOUT_KEY = 'pokayori:reader:layout';

export const DEFAULT_READER_PREFS: ReaderPrefs = {
  mode: null,
  direction: null,
  width: 'standard',
  quality: 'original',
  background: 'theme',
  autoScroll: 0,
  autoHideChrome: true,
  fit: 'width',
  spacing: 'none',
  showProgress: true,
};

export function resolveEffectiveMode(
  prefs: ReaderPrefs,
  mediaType?: 'manga' | 'manhwa'
): ReaderMode {
  if (prefs.mode) return prefs.mode;
  return mediaType === 'manga' ? 'single' : 'vertical';
}

export function resolveEffectiveDirection(
  prefs: ReaderPrefs,
  mediaType?: 'manga' | 'manhwa'
): ReadingDirection {
  if (prefs.direction) return prefs.direction;
  return mediaType === 'manga' ? 'rtl' : 'ltr';
}

export function loadReaderPrefs(): ReaderPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_READER_PREFS };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReaderPrefs>;
      return {
        mode:
          parsed.mode === 'vertical' || parsed.mode === 'single' || parsed.mode === 'double'
            ? parsed.mode
            : null,
        direction: parsed.direction === 'rtl' || parsed.direction === 'ltr' ? parsed.direction : null,
        width:
          parsed.width === 'compact' ||
          parsed.width === 'standard' ||
          parsed.width === 'wide' ||
          parsed.width === 'full'
            ? parsed.width
            : 'standard',
        quality: parsed.quality === 'data-saver' ? 'data-saver' : 'original',
        background:
          parsed.background === 'theme' ||
          parsed.background === 'obsidian' ||
          parsed.background === 'sepia' ||
          parsed.background === 'paper' ||
          parsed.background === 'espresso'
            ? parsed.background
            : 'theme',
        fit: parsed.fit === 'screen' ? 'screen' : 'width',
        spacing: parsed.spacing === 'small' || parsed.spacing === 'comfortable' ? parsed.spacing : 'none',
        showProgress: typeof parsed.showProgress === 'boolean' ? parsed.showProgress : true,
        autoScroll:
          parsed.autoScroll === 1 || parsed.autoScroll === 2 || parsed.autoScroll === 3
            ? parsed.autoScroll
            : 0,
        autoHideChrome:
          typeof parsed.autoHideChrome === 'boolean' ? parsed.autoHideChrome : true,
      };
    }

    // Migrate legacy width/layout keys cleanly if present
    const legacyWidth = localStorage.getItem(LEGACY_WIDTH_KEY);
    const legacyLayout = localStorage.getItem(LEGACY_LAYOUT_KEY);
    return {
      ...DEFAULT_READER_PREFS,
      width:
        legacyWidth === 'compact' || legacyWidth === 'standard' || legacyWidth === 'wide'
          ? legacyWidth
          : 'standard',
      mode: legacyLayout === 'paged' ? 'single' : legacyLayout === 'vertical' ? 'vertical' : null,
    };
  } catch {
    return { ...DEFAULT_READER_PREFS };
  }
}

export function saveReaderPrefs(patch: Partial<ReaderPrefs>): ReaderPrefs {
  const next = { ...loadReaderPrefs(), ...patch };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    if (next.width !== 'full') {
      localStorage.setItem(LEGACY_WIDTH_KEY, next.width);
    }
  } catch {
    // Private session
  }
  return next;
}

export function resetReaderPrefs(): ReaderPrefs {
  try {
    localStorage.removeItem(PREFS_KEY);
    localStorage.removeItem(LEGACY_WIDTH_KEY);
    localStorage.removeItem(LEGACY_LAYOUT_KEY);
  } catch {
    // Private session
  }
  return { ...DEFAULT_READER_PREFS };
}
