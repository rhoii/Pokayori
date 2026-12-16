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
          fill="var(--bg)"
          stroke="var(--accent)"
          strokeWidth="1.75"
        />
        {/* Minimalist sun rays */}
        <path
          d="M18 7.2V9.8M10.4 10.6L12.2 12.4M25.6 10.6L23.8 12.4"
          stroke="var(--accent)"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        {/* Rising sun dome hugging the film wave */}
        <path
          d="M10.8 21.3A7.2 7.2 0 0 1 25.2 21.3C22.8 22.1 20.1 21.8 18 21.1C15.7 20.4 13.1 20.5 10.8 21.3Z"
          fill="var(--accent)"
        />
        {/* Clean play triangle cutout inside the sun */}
        <path
          d="M16.4 14.9L21.1 17.4L16.4 19.9V14.9Z"
          fill="var(--bg)"
          stroke="var(--bg)"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
        {/* Flowing minimalist filmstrip ribbon */}
        <path
          d="M7.5 24.4C11.8 22.4 15.8 22.6 19.5 24C22.8 25.2 25.8 24.8 28.5 23.2V27C25.8 28.6 22.8 29 19.5 27.8C15.8 26.4 11.8 26.2 7.5 28.2V24.4Z"
          fill="var(--accent)"
        />
        {/* Four balanced sprocket cutouts */}
        <rect x="9.6" y="24.5" width="2.2" height="1.8" rx="0.45" transform="rotate(-14 10.7 25.4)" fill="var(--bg)" />
        <rect x="14.3" y="23.9" width="2.2" height="1.8" rx="0.45" transform="rotate(10 15.4 24.8)" fill="var(--bg)" />
        <rect x="19.1" y="25.0" width="2.2" height="1.8" rx="0.45" transform="rotate(14 20.2 25.9)" fill="var(--bg)" />
        <rect x="23.9" y="25.2" width="2.2" height="1.8" rx="0.45" transform="rotate(-14 25.0 26.1)" fill="var(--bg)" />
      </svg>
      {showWordmark && (
        <span className="font-display text-xl font-semibold tracking-tight text-ink">
          Pokayori
        </span>
      )}
    </span>
  );
}
