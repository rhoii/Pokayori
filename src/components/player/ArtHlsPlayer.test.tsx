import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  it('keeps loading until playable and shows buffering again until playback resumes', async () => {
    render(<ArtHlsPlayer title="Video" sources={[{ id: 's1', url: PUBLIC_HLS_TEST_STREAM, type: 'hls', label: 'HLS' }]}
      resumeKey="test:loading" />);
    await waitFor(() => expect(artInstances).toHaveLength(1));
    expect(screen.getByRole('status')).toHaveTextContent('Loading episode…');
    act(() => { hlsInstances[0].handlers.hlsManifestParsed('hlsManifestParsed'); });
    expect(screen.getByRole('status')).toBeInTheDocument();
    act(() => { artInstances[0].handlers['video:canplay'](); });
    expect(screen.queryByRole('status')).toBeNull();
    act(() => { artInstances[0].handlers['video:waiting'](); });
    expect(screen.getByRole('status')).toHaveTextContent('Loading scene…');
    act(() => { artInstances[0].handlers['video:playing'](); });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('adds the episode trigger and one fullscreen control without rebuilding for callback changes', async () => {
    const open = vi.fn();
    const fullscreen = vi.fn();
    const props = { title: 'TV', sources: [{ id: 's1', url: PUBLIC_HLS_TEST_STREAM, type: 'hls' as const, label: 'HLS' }],
      resumeKey: 'test:tv', movieTvSeeking: true };
    const { rerender } = render(<ArtHlsPlayer {...props} onOpenEpisodes={open} onToggleFullscreen={fullscreen} />);
    await waitFor(() => expect(artInstances).toHaveLength(1));
    const controls = artInstances[0].opts.controls as Array<{ name: string; html: HTMLElement }>;
    const host = controls.find(control => control.name === 'movie-tv-fullscreen')!.html;
    fireEvent.click(screen.getByRole('button', { name: 'Episodes' }));
    expect(open).toHaveBeenCalledOnce();
    fireEvent.click(within(host).getByRole('button', { name: 'Enter fullscreen' }));
    expect(fullscreen).toHaveBeenCalledOnce();
    const updated = vi.fn();
    rerender(<ArtHlsPlayer {...props} onOpenEpisodes={updated} onToggleFullscreen={fullscreen} />);
    const trigger = screen.getByRole('button', { name: 'Episodes' });
    fireEvent.click(trigger);
    expect(updated).toHaveBeenCalledOnce();
    expect(artInstances).toHaveLength(1);
  });

  it('reports live movie/TV samples and flushes on pause and seek', async () => {
    const progress = vi.fn();
    render(<ArtHlsPlayer title="TV" resumeKey="tv:1:1" movieTvSeeking onPlaybackProgress={progress}
      sources={[{ id: 'one', url: PUBLIC_HLS_TEST_STREAM, type: 'hls', label: 'Main' }]} />);
    await waitFor(() => expect(artInstances).toHaveLength(1));
    const art = artInstances[0];
    act(() => {
      art.currentTime = 1;
      art.handlers['video:timeupdate']();
      art.currentTime = 2;
      art.handlers['video:timeupdate']();
      art.handlers['video:pause']();
      art.currentTime = 20;
      art.handlers['video:seeked']();
    });
    expect(progress).toHaveBeenCalledWith(1, 600, false);
    expect(progress).toHaveBeenCalledWith(2, 600, false);
    expect(progress).toHaveBeenCalledWith(2, 600, true);
    expect(progress).toHaveBeenCalledWith(20, 600, true);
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

  it('saves a seeked position and preserves it when switching servers', async () => {
    render(<ArtHlsPlayer title="Movie" resumeKey="pokayori:test:seek"
      sources={[
        { id: 'one', url: PUBLIC_HLS_TEST_STREAM, type: 'hls', label: 'First' },
        { id: 'two', url: 'https://media.example.org/backup.m3u8', type: 'hls', label: 'Second' },
      ]}
      subtitles={[{ url: 'https://media.example.org/en.vtt', label: 'English' }]} />);
    await waitFor(() => expect(artInstances.length).toBe(1));
    expect(artInstances[0].opts.subtitle).toMatchObject({ url: 'https://media.example.org/en.vtt' });
    act(() => {
      artInstances[0].currentTime = 75;
      artInstances[0].handlers['video:timeupdate']();
    });
    expect(localStorage.getItem('pokayori:test:seek')).toBe('75');
    fireEvent.click(screen.getByRole('button', { name: 'Second' }));
    await waitFor(() => expect(artInstances.length).toBe(2));
    act(() => { artInstances[1].handlers.ready(); });
    expect(artInstances[1].currentTime).toBe(75);
  });

  it('uses the saved movie/TV seek duration without capturing form input', async () => {
    render(<ArtHlsPlayer title="Movie" resumeKey="seek-test" movieTvSeeking
      sources={[{ id: 'one', url: PUBLIC_HLS_TEST_STREAM, type: 'hls', label: 'Main' }]} />);
    await waitFor(() => expect(artInstances.length).toBe(1));
    const art = artInstances[0];
    const settings = art.opts.settings as Array<{ html: string; onSelect?: (item: { step: number }) => void }>;
    const seek = settings.find(item => item.html === 'Seek duration')!;
    act(() => { seek.onSelect?.({ step: 15 }); });
    art.currentTime = 30;
    const controls = art.opts.controls as Array<{ name: string; click: (this: unknown) => void }>;
    act(() => { controls.find(control => control.name === 'movie-tv-rewind')!.click.call(art); });
    expect(art.currentTime).toBe(15);
    act(() => { controls.find(control => control.name === 'movie-tv-forward')!.click.call(art); });
    expect(art.currentTime).toBe(30);
    fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
    expect(art.currentTime).toBe(15);
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    expect(art.currentTime).toBe(30);
    expect(screen.getByText('+15s')).toBeInTheDocument();
    const input = document.createElement('input');
    document.body.append(input);
    fireEvent.keyDown(input, { key: 'ArrowLeft' });
    expect(art.currentTime).toBe(30);
    input.remove();
    expect(localStorage.getItem('pokayori:movie-tv:seek-step')).toBe('15');
  });
});
