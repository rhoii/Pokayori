import React from 'react';

interface PokayoriLogoProps {
  className?: string;
  showWordmark?: boolean;
}

export function PokayoriLogo({ className = '', showWordmark = true }: PokayoriLogoProps) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width="32"
        height="32"
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="2"
          y="2"
          width="32"
          height="32"
          rx="10"
          fill="var(--surface)"
          stroke="var(--accent)"
          strokeWidth="2"
        />
        <path
          d="M9 24.5C9 19.5 13 15.5 18 15.5C23 15.5 27 19.5 27 24.5"
          fill="var(--accent)"
          fillOpacity="0.25"
        />
        <circle cx="18" cy="18" r="5" fill="var(--accent)" />
        <path
          d="M8 25.5H28"
          stroke="var(--text-primary)"
          strokeOpacity="0.65"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
        <path
          d="M18 8V10.5M11.5 11.5L13.2 13.2M24.5 11.5L22.8 13.2"
          stroke="var(--accent)"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
      {showWordmark && (
        <span className="font-display text-xl font-semibold tracking-tight text-ink">
          Pokayori
        </span>
      )}
    </span>
  );
}
