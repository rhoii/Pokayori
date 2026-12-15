import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { ArtHlsPlayer } from './ArtHlsPlayer';

const PUBLIC_HLS_TEST_STREAM = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

const artInstances: Array<{
  opts: Record<string, unknown>;
  handlers: Record<string, () => void>;
  addedSettings: Array<{ name?: string; html?: string }>;
  currentTime: number;
  duration: number;
}> = [];

const hlsInstances: Array<{
  loadedUrl: string;
  handlers: Record<string, (ev: string, data?: unknown) => void>;
  levels: Array<{ height: number }>;
  audioTracks: Array<{ name: string; lang: string }>;
  audioTrack: number;
  currentLevel: number;
}> = [];

vi.mock('artplayer', () => {
  class MockArtplayer {
    opts: Record<string, unknown>;
    handlers: Record<string, () => void> = {};
    addedSettings: Array<{ name?: string; html?: string }> = [];
    currentTime = 0;
    duration = 600;
    subtitle = { show: true, switch: vi.fn(), style: vi.fn() };
    setting = {
      add: (item: { name?: string; html?: string }) => {
        this.addedSettings.push(item);
      },
    };
    constructor(opts: Record<string, unknown>) {
      this.opts = opts;
      artInstances.push(this);
      const customType = opts.customType as { m3u8?: (video: HTMLVideoElement, url: string, inst: unknown) => void } | undefined;
      if (opts.type === 'm3u8' && customType?.m3u8) {
        customType.m3u8(document.createElement('video'), String(opts.url), this);
      }
    }
    on(event: string, fn: () => void) {
      this.handlers[event] = fn;
    }
    destroy() {}
  }
  return { default: MockArtplayer };
});

vi.mock('hls.js', () => {
  class MockHls {
    static isSupported = () => true;
    static Events = { MANIFEST_PARSED: 'hlsManifestParsed', ERROR: 'hlsError' };
    static ErrorTypes = { NETWORK_ERROR: 'networkError', MEDIA_ERROR: 'mediaError' };
    loadedUrl = '';
    handlers: Record<string, (ev: string, data?: unknown) => void> = {};
    levels = [{ height: 720 }, { height: 1080 }];
    audioTracks = [
      { name: 'English', lang: 'en' },
      { name: 'Japanese', lang: 'ja' },
    ];
    audioTrack = 0;
    currentLevel = -1;
    constructor() {
      hlsInstances.push(this);
    }
    loadSource(url: string) {
      this.loadedUrl = url;
    }
    attachMedia() {}
    on(event: string, fn: (ev: string, data?: unknown) => void) {
      this.handlers[event] = fn;
    }
    startLoad() {}
    recoverMediaError() {}
    destroy() {}
  }
  return { default: MockHls };
});

describe('ArtHlsPlayer with public HLS test stream', () => {
  beforeEach(() => {
    artInstances.length = 0;
    hlsInstances.length = 0;
    localStorage.clear();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('loads a public HLS test stream, exposes conditional quality/audio settings, and resumes playback', async () => {
    localStorage.setItem('pokayori:test:resume', '120');
    const onEnded = vi.fn();

    render(
      <ArtHlsPlayer
        title="Big Buck Bunny"
        sources={[
          { id: 's1', url: PUBLIC_HLS_TEST_STREAM, type: 'hls', label: 'Primary HLS' },
          { id: 's2', url: PUBLIC_HLS_TEST_STREAM, type: 'hls', label: 'Backup HLS' },
        ]}
        resumeKey="pokayori:test:resume"
        autoNext
        onEnded={onEnded}
      />
    );

    await waitFor(() => expect(artInstances.length).toBe(1));
    expect(artInstances[0].opts.theme).toBe('#f4a261');
    expect(artInstances[0].opts.pip).toBe(true);
    expect(artInstances[0].opts.hotkey).toBe(true);
    expect(hlsInstances[0].loadedUrl).toBe(PUBLIC_HLS_TEST_STREAM);

    // Trigger MANIFEST_PARSED -> adds Quality and Audio settings only because >1 exist
    act(() => {
      hlsInstances[0].handlers.hlsManifestParsed('hlsManifestParsed');
    });
    expect(artInstances[0].addedSettings.map((s) => s.html)).toEqual(['Quality', 'Audio']);

    // Resume from saved position on ready
    act(() => {
      artInstances[0].handlers.ready();
    });
    expect(artInstances[0].currentTime).toBe(120);

    // Auto-next fires on video:ended
    act(() => {
      artInstances[0].handlers['video:ended']();
    });
    expect(onEnded).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('pokayori:test:resume')).toBeNull();

    // Server selector buttons rendered because >1 source
    expect(screen.getByRole('button', { name: 'Primary HLS' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Backup HLS' })).toBeInTheDocument();
  });

  it('automatically falls back to the second source on fatal HLS error', async () => {
    render(
      <ArtHlsPlayer
        title="Fallback Test"
        sources={[
          { id: 's1', url: 'https://broken.example/a.m3u8', type: 'hls', label: 'Server 1' },
          { id: 's2', url: PUBLIC_HLS_TEST_STREAM, type: 'hls', label: 'Server 2' },
        ]}
        resumeKey="pokayori:test:fallback"
      />
    );

    await waitFor(() => expect(hlsInstances.length).toBe(1));
    act(() => {
      hlsInstances[0].handlers.hlsError('hlsError', { fatal: true, type: 'otherError' });
    });

    await waitFor(() => expect(hlsInstances.length).toBe(2));
    expect(hlsInstances[1].loadedUrl).toBe(PUBLIC_HLS_TEST_STREAM);
  });
});
