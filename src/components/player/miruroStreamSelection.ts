export interface MiruroStreamOptionLike {
  label: string;
}

/** Prefer the requested Shinpachi subbed server without changing the provider's option order. */
export function defaultMiruroStreamIndex(options: readonly MiruroStreamOptionLike[]) {
  const preferred = options.findIndex(
    (option) => !/\bdub\b|dubbed/i.test(option.label) && /\bvault-6-direct-1\b/i.test(option.label)
  );
  if (preferred >= 0) return preferred;
  const firstSub = options.findIndex((option) => !/\bdub\b|dubbed/i.test(option.label));
  return firstSub >= 0 ? firstSub : 0;
}
