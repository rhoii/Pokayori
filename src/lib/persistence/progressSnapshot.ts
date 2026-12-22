export type ProgressSnapshot = Record<string, string>;
export type ProgressDocument = { version: number; data: ProgressSnapshot };

// Only application progress and library data belong in the remote document.
export function isProgressKey(key: string) {
  return key.length <= 300 && (key === 'pokayori_shelf_v1' || key === 'pokayori:favorites:v1' ||
    /^pokayori:(?:play|watch-progress|animepahe|movie-tv:progress:v1|cinepro|chapter|reader|anime-recovery-dismissed):.+/.test(key));
}

export function readProgressSnapshot(storage: Storage): ProgressSnapshot {
  const data: ProgressSnapshot = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key && isProgressKey(key)) {
      const value = storage.getItem(key);
      if (value !== null) data[key] = value;
    }
  }
  return data;
}

export function validProgressSnapshot(raw: unknown): raw is ProgressSnapshot {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const entries = Object.entries(raw);
  return entries.length <= 6000 && entries.every(([key, value]) => isProgressKey(key) &&
    typeof value === 'string' && value.length <= 250000) && JSON.stringify(raw).length <= 1500000;
}

// On concurrent edits, keep the server's value for the same key and retain
// conflicting local values separately for recovery.
export function mergeProgress(base: ProgressSnapshot, local: ProgressSnapshot, remote: ProgressSnapshot) {
  const data: ProgressSnapshot = { ...remote };
  const conflicts: ProgressSnapshot = {};
  for (const key of new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) {
    if (local[key] === base[key]) continue;
    if (remote[key] !== base[key] && remote[key] !== local[key]) {
      if (local[key] !== undefined) conflicts[key] = local[key];
      continue;
    }
    if (local[key] === undefined) delete data[key];
    else data[key] = local[key];
  }
  return { data, conflicts };
}
