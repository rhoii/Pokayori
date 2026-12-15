import React from 'react';

export default function Loading() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-sm text-muted"
    >
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
      <span className="font-display text-xs tracking-wide text-muted">Loading...</span>
    </div>
  );
}
