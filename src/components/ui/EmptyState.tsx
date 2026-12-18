import React from 'react';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`mx-auto flex max-w-md flex-col items-center px-6 py-12 text-center ${className}`}
    >
      {icon && (
        <div
          aria-hidden="true"
          className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-muted"
        >
          {icon}
        </div>
      )}
      <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
        {title}
      </h2>
      {description && (
        <p className="mt-1.5 text-sm leading-relaxed text-muted">{description}</p>
      )}
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">{action}</div>}
    </div>
  );
}
