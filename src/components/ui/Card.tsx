import React from 'react';

export function Card({
  children,
  className = '',
  hover = false,
}: {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
}) {
  return (
    <div
      className={`rounded-2xl border border-border bg-surface shadow-cozy-sm ${
        hover ? 'transition-all duration-200 hover:-translate-y-0.5 hover:border-accent/50 hover:bg-elevated' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
}
