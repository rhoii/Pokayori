import React from 'react';
import { PokayoriLogo } from '@/components/layout/PokayoriLogo';

export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      className="animate-pk-fade flex min-h-[60vh] flex-col items-center justify-center px-6 text-center"
    >
      <div className="flex flex-col items-center gap-5">
        {/* Quiet breathing Pokayori sunset emblem */}
        <div className="animate-pk-lantern scale-125">
          <PokayoriLogo showWordmark={false} />
        </div>

        {/* Hairline amber bookmark progress sweep */}
        <div
          aria-hidden="true"
          className="relative h-[2px] w-28 overflow-hidden rounded-full bg-border"
        >
          <span className="animate-pk-bookmark-sweep absolute inset-y-0 left-0 w-12 rounded-full bg-accent" />
        </div>

        {/* Restrained editorial serif caption */}
        <p className="font-display text-sm italic tracking-wide text-muted">
          Setting the scene&hellip;
        </p>
      </div>
    </div>
  );
}
