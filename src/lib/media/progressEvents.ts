export const PROGRESS_CHANGED = 'pokayori:progress-changed';

// Storage events only fire in other tabs. Notify same-tab views after a write.
export function notifyProgressChanged() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PROGRESS_CHANGED));
}
