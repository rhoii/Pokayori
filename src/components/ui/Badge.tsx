import React from 'react';

export function Badge({
  children,
  variant = 'default',
  className = '',
}: {
  children: React.ReactNode;
  variant?: 'default' | 'accent' | 'sage' | 'rose';
  className?: string;
}) {
  const styles = {
    default: 'bg-elevated text-muted border-border',
    accent: 'bg-accent/15 text-accent border-accent/30',
    sage: 'bg-sage/15 text-sage border-sage/30',
    rose: 'bg-rose/15 text-rose border-rose/30',
  };

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}
