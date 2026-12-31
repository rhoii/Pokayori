import React from 'react';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pk-shimmer rounded-xl border border-border-subtle/40 bg-surface/75 ${className}`}
    />
  );
}
