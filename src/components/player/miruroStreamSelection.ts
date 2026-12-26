export interface MiruroStreamOptionLike {
  label: string;
}

/** Prefer the requested Shinpachi server without changing the provider's option order. */
export function defaultMiruroStreamIndex(options: readonly MiruroStreamOptionLike[]) {
  const preferred = options.findIndex((option) => /\bvault-6-direct-1\b/i.test(option.label));
  return preferred >= 0 ? preferred : 0;
}
