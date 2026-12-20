type ScreenPrefs = { subtitle?: string; quality?: number };
const KEY = 'pokayori:movie-tv:screen-prefs:v1';

export function loadScreenPrefs(): ScreenPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '{}') as ScreenPrefs;
    return { subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : undefined,
      quality: typeof raw.quality === 'number' && Number.isFinite(raw.quality) && raw.quality > 0 ? raw.quality : undefined };
  } catch { return {}; }
}

export function saveScreenPrefs(patch: ScreenPrefs) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...loadScreenPrefs(), ...patch })); } catch {}
}
