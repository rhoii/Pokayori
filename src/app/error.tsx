'use client';

import React from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button, buttonClasses } from '@/components/ui/Button';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="animate-pk-page mx-auto my-16 max-w-lg text-center">
      <Card className="p-8 sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-rose">
          Something flickered
        </p>
        <h1 className="mt-3 font-display text-2xl font-semibold text-ink">
          A cozy pause while we tidy up
        </h1>
        <p className="mt-3 text-sm text-muted">
          {error.message || 'An unexpected issue occurred while loading this page.'}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button onClick={() => reset()}>Try Again</Button>
          <Link href="/" className={buttonClasses({ variant: 'secondary' })}>
            Back to Home
          </Link>
        </div>
      </Card>
    </div>
  );
}
