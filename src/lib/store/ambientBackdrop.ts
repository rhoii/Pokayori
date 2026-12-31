type Listener = (url: string | null) => void;

let currentAmbientUrl: string | null = null;
const listeners = new Set<Listener>();

export function getAmbientBackdrop(): string | null {
  return currentAmbientUrl;
}

export function setAmbientBackdrop(url: string | null): void {
  const next = url?.trim() || null;
  if (next === currentAmbientUrl) return;
  currentAmbientUrl = next;
  listeners.forEach((listener) => listener(currentAmbientUrl));
}

export function subscribeAmbientBackdrop(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
