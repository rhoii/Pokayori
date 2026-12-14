import React from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';

export default function NotFound() {
  return (
    <div className="mx-auto my-16 max-w-lg text-center">
      <Card className="p-8 sm:p-10">
        <p className="text-xs font-semibold uppercase tracking-widest text-accent">
          Page Not Found
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-ink">
          This shelf is quiet
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          The story or page you were looking for could not be found. Let&apos;s bring you
          back to the warm light of Pokayori.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link href="/">
            <Button>Return Home</Button>
          </Link>
          <Link href="/explore">
            <Button variant="secondary">Explore Stories</Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
