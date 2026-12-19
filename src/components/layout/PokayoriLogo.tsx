import React from 'react';
import Image from 'next/image';

interface PokayoriLogoProps {
  className?: string;
  showWordmark?: boolean;
}

export function PokayoriLogo({ className = '', showWordmark = true }: PokayoriLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <Image src="/brand/pokayori-mark.png" width={32} height={32}
        alt="" aria-hidden="true" className="shrink-0" />
      {showWordmark && (
        <span className="font-display text-xl font-semibold tracking-tight text-ink">Pokayori</span>
      )}
    </span>
  );
}
