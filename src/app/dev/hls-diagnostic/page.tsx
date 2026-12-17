import React from 'react';
import { notFound } from 'next/navigation';
import { HlsDiagnosticClient } from './HlsDiagnosticClient';

export const dynamic = 'force-dynamic';

export default function HlsDiagnosticPage() {
  if (process.env.NODE_ENV !== 'development') {
    notFound();
  }
  return <HlsDiagnosticClient />;
}
