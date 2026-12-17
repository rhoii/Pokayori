'use client';

import React from 'react';
import { ArtHlsPlayer } from '@/components/player/ArtHlsPlayer';

const MUX_TEST_STREAM = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

export function HlsDiagnosticClient() {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div className="space-y-1">
        <p className="text-[11px] font-semibold uppercase tracking-widest text-accent">
          Development Diagnostic Only
        </p>
        <h1 className="font-display text-2xl font-semibold text-ink">
          Pokayori Native ArtPlayer + HLS.js Verification
        </h1>
        <p className="text-xs text-muted">
          Direct Mux public HLS master playlist (bypasses CinePro &amp; BingeBang).
        </p>
      </div>

      <ArtHlsPlayer
        title="Mux HLS Diagnostic Stream"
        sources={[
          {
            id: 'mux-diagnostic-hls',
            url: MUX_TEST_STREAM,
            type: 'hls',
            label: 'Mux Adaptive HLS',
            quality: 'Auto',
            provider: 'Mux Diagnostic',
          },
        ]}
        resumeKey="pokayori:dev:mux-diagnostic"
      />
    </div>
  );
}
