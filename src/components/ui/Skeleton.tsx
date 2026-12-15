import React from 'react';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pk-shimmer rounded-xl bg-elevated ${className}`}
    />
  );
}
