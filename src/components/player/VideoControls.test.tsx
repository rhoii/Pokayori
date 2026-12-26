import React, { useRef, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { VideoControls } from './VideoControls';
import { loadPlayerPrefs } from '@/lib/media/playerPrefs';

function Player({ tracks = [], levels = [], visible = true, controlled = false, srcKey, subtitleTrackScope, subtitleReferer }: {
  tracks?: Array<{ src: string; label: string; language?: string }>;
  levels?: Array<{ index: number; label: string }>;
  visible?: boolean;
  controlled?: boolean;
  srcKey?: string;
  subtitleTrackScope?: 'stream' | 'watch';
  subtitleReferer?: string;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const container = useRef<HTMLDivElement>(null);
  const [subtitlePreference, setSubtitlePreference] = useState<string | null | undefined>(undefined);
  return <div ref={container}>
    <video ref={video} />
    {visible && <VideoControls videoRef={video} containerRef={container} levels={levels} quality={-1}
      srcKey={srcKey} subtitleTrackScope={subtitleTrackScope} subtitleReferer={subtitleReferer}
      onQualityChange={() => {}} speed={1} onSpeedChange={() => {}} tracks={tracks}
      subtitlePreference={controlled ? subtitlePreference : undefined}
      onSubtitlePreferenceChange={controlled ? setSubtitlePreference : undefined} />}
  </div>;
}

afterEach(() => { localStorage.clear(); vi.unstubAllGlobals(); });

it('uses the saved seek interval for buttons and arrows, clamping to video bounds', () => {
  const { container, unmount } = render(<Player />);
  const video = container.querySelector('video')!;
  Object.defineProperty(video, 'duration', { value: 100 });
  video.currentTime = 10;
  fireEvent.click(screen.getByRole('button', { name: 'Player settings' }));
  fireEvent.click(screen.getByRole('button', { name: /Playback Settings/i }));
  fireEvent.click(screen.getByRole('button', { name: '15s' }));
  expect(loadPlayerPrefs().skipStep).toBe(15);
  fireEvent.keyDown(document.body, { key: 'ArrowLeft' });
  expect(video.currentTime).toBe(0);
  fireEvent.keyDown(document.body, { key: 'ArrowRight' });
  expect(video.currentTime).toBe(15);
  fireEvent.click(screen.getByRole('button', { name: 'Forward 15 seconds' }));
  expect(video.currentTime).toBe(30);
  expect(screen.getByText('+15s')).toBeInTheDocument();
  video.currentTime = 98;
  fireEvent.click(screen.getByRole('button', { name: 'Forward 15 seconds' }));
  expect(video.currentTime).toBe(100);
  unmount();
  render(<Player />);
  expect(screen.getByRole('button', { name: 'Rewind 15 seconds' })).toBeInTheDocument();
});

it('draws each actual buffered range without filling gaps between ranges', async () => {
  const view = render(<Player srcKey="stream-one" />);
  const { container } = view;
  const video = container.querySelector('video')!;
  Object.defineProperty(video, 'duration', { configurable: true, value: 100 });
  Object.defineProperty(video, 'buffered', { configurable: true, value: {
    length: 2,
    start: (index: number) => index === 0 ? 0 : 60,
    end: (index: number) => index === 0 ? 25 : 75,
  } });
  fireEvent.durationChange(video);
  video.currentTime = 20;
  fireEvent.timeUpdate(video);
  fireEvent.progress(video);
  await waitFor(() => expect(container.querySelectorAll('[data-buffer-range]')).toHaveLength(2));
  const ranges = Array.from(container.querySelectorAll<HTMLElement>('[data-buffer-range]'));
  expect(ranges[0].style.left).toBe('0%');
  expect(ranges[0].style.width).toBe('25%');
  expect(ranges[1].style.left).toBe('60%');
  expect(ranges[1].style.width).toBe('15%');
  expect(container.querySelector<HTMLElement>('[data-played-range]')?.style.width).toBe('20%');

  Object.defineProperty(video, 'buffered', { configurable: true, value: { length: 0 } });
  view.rerender(<Player srcKey="stream-two" />);
  await waitFor(() => expect(container.querySelectorAll('[data-buffer-range]')).toHaveLength(0));
});

it('clears pre-seek ranges and redraws from the current ranges after forward and backward seeks', async () => {
  const view = render(<Player srcKey="shinpachi-stream" />);
  const video = view.container.querySelector('video')!;
  Object.defineProperty(video, 'duration', { configurable: true, value: 100 });
  let actualRanges = [
    { start: 0, end: 25 },
    { start: 60, end: 75 },
  ];
  Object.defineProperty(video, 'buffered', { configurable: true, get: () => ({
    length: actualRanges.length,
    start: (index: number) => actualRanges[index].start,
    end: (index: number) => actualRanges[index].end,
  }) });
  fireEvent.durationChange(video);
  fireEvent.progress(video);
  await waitFor(() => expect(view.container.querySelectorAll('[data-buffer-range]')).toHaveLength(2));

  video.currentTime = 65;
  fireEvent.seeking(video);
  expect(view.container.querySelectorAll('[data-buffer-range]')).toHaveLength(0);
  actualRanges = [{ start: 0, end: 25 }, { start: 60, end: 75 }];
  fireEvent.seeked(video);
  await waitFor(() => {
    const ranges = Array.from(view.container.querySelectorAll<HTMLElement>('[data-buffer-range]'));
    expect(ranges).toHaveLength(1);
    expect(ranges[0].style.left).toBe('60%');
  });

  video.currentTime = 20;
  fireEvent.seeking(video);
  expect(view.container.querySelectorAll('[data-buffer-range]')).toHaveLength(0);
  actualRanges = [{ start: 0, end: 30 }, { start: 62, end: 74 }];
  fireEvent.seeked(video);
  await waitFor(() => {
    const ranges = Array.from(view.container.querySelectorAll<HTMLElement>('[data-buffer-range]'));
    expect(ranges).toHaveLength(1);
    expect(ranges[0].style.width).toBe('30%');
  });

  actualRanges = [{ start: 0, end: 38 }, { start: 62, end: 74 }];
  fireEvent.progress(video);
  await waitFor(() => expect(view.container.querySelector<HTMLElement>('[data-buffer-range]')?.style.width).toBe('38%'));
});

it('re-reads buffered ranges after the browser settles them following seeked', async () => {
  const view = render(<Player srcKey="yorozuya-stream" />);
  const video = view.container.querySelector('video')!;
  Object.defineProperty(video, 'duration', { configurable: true, value: 100 });
  let actualRanges = [{ start: 0, end: 20 }, { start: 60, end: 70 }];
  Object.defineProperty(video, 'buffered', { configurable: true, get: () => ({
    length: actualRanges.length,
    start: (index: number) => actualRanges[index].start,
    end: (index: number) => actualRanges[index].end,
  }) });
  fireEvent.durationChange(video);
  fireEvent.progress(video);
  await waitFor(() => expect(view.container.querySelectorAll('[data-buffer-range]')).toHaveLength(2));

  fireEvent.seeking(video);
  actualRanges = [{ start: 0, end: 20 }, { start: 60, end: 70 }];
  fireEvent.seeked(video);
  setTimeout(() => { actualRanges = [{ start: 0, end: 32 }, { start: 60, end: 70 }]; }, 60);

  await waitFor(() => {
    const ranges = Array.from(view.container.querySelectorAll<HTMLElement>('[data-buffer-range]'));
    expect(ranges[0]?.style.width).toBe('32%');
    expect(ranges).toHaveLength(1);
  });
  view.unmount();
});

it('preserves the selected subtitle by language/label across source changes and reports unavailable tracks', async () => {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(() => Promise.resolve(new Response('WEBVTT\n\n00:00:02.000 --> 00:00:04.000\nCaption', { status: 200 }))));
  const firstTracks = [
    { src: '/en-a.vtt', label: 'English', language: 'en' },
    { src: '/ja-a.vtt', label: 'Japanese', language: 'ja' },
  ];
  const view = render(<Player controlled tracks={firstTracks} />);
  fireEvent.click(screen.getByRole('button', { name: 'Player settings' }));
  fireEvent.click(await screen.findByRole('button', { name: /Subtitles English/ }));
  await screen.findByRole('button', { name: /English/ });
  fireEvent.click(screen.getByRole('button', { name: /Japanese/ }));
  await waitFor(() => expect(screen.getByRole('button', { name: /Japanese/ })).toHaveClass('bg-accent'));

  view.rerender(<Player controlled visible={false} tracks={[]} />);
  view.rerender(<Player controlled tracks={[
    { src: '/en-b.vtt', label: 'English', language: 'en' },
    { src: '/ja-b.vtt', label: 'Japanese forced', language: 'ja' },
  ]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Player settings' }));
  await waitFor(() => expect(screen.getByRole('button', { name: /Subtitles Japanese forced/ })).toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: /Subtitles Japanese forced/ }));
  await screen.findByRole('button', { name: /Japanese forced/ });
  await waitFor(() => expect(screen.getByRole('button', { name: /Japanese forced/ })).toHaveClass('bg-accent'));

  view.rerender(<Player controlled tracks={[{ src: '/en-c.vtt', label: 'English', language: 'en' }]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Player settings' }));
  expect(await screen.findByRole('button', { name: /Subtitles Unavailable on source/ })).toBeInTheDocument();
});

it('renders loaded subtitle cues over the video and clears them when the track is turned off', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
    'WEBVTT\n\n00:00:02.000 --> 00:00:04.000\nCaption from Shinpachi',
    { status: 200, headers: { 'Content-Type': 'text/vtt' } },
  )));
  const { container } = render(<Player tracks={[{ src: '/api/hls?url=subtitle', label: 'English', language: 'en' }]} />);
  const video = container.querySelector('video')!;
  video.currentTime = 3;
  fireEvent.timeUpdate(video);
  expect(await screen.findByText('Caption from Shinpachi')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Player settings' }));
  fireEvent.click(screen.getByRole('button', { name: /Subtitles English/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Off' }));
  expect(screen.queryByText('Caption from Shinpachi')).not.toBeInTheDocument();
});

it('reloads the selected language from the newly selected stream instead of reusing the prior stream URL', async () => {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    const caption = url.includes('icarus') ? 'Icarus caption' : url.includes('cf') ? 'CF caption' : 'Vault caption';
    return Promise.resolve(new Response(`WEBVTT\n\n00:00:02.000 --> 00:00:05.000\n${caption}`, { status: 200 }));
  });
  vi.stubGlobal('fetch', fetchMock);

  const view = render(<Player controlled tracks={[
    { src: '/subtitles/vault-en.vtt', label: 'English', language: 'en' },
  ]} />);
  const video = view.container.querySelector('video')!;
  video.currentTime = 3;
  fireEvent.timeUpdate(video);
  expect(await screen.findByText('Vault caption')).toBeInTheDocument();

  view.rerender(<Player controlled tracks={[
    { src: '/subtitles/icarus-en.vtt', label: 'English', language: 'en' },
  ]} />);
  expect(await screen.findByText('Icarus caption')).toBeInTheDocument();
  expect(screen.queryByText('Vault caption')).not.toBeInTheDocument();
  expect(fetchMock.mock.calls.map(([input]) => String(input))).toEqual([
    '/subtitles/vault-en.vtt',
    '/subtitles/icarus-en.vtt',
  ]);

  view.rerender(<Player controlled tracks={[
    { src: '/subtitles/cf-en.vtt', label: 'English', language: 'en' },
  ]} />);
  expect(await screen.findByText('CF caption')).toBeInTheDocument();
  expect(screen.queryByText('Icarus caption')).not.toBeInTheDocument();
});

it('uses subtitle renditions advertised by the selected HLS stream before watch-level fallback tracks', async () => {
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/hls?url=icarus-master.m3u8')) {
      return Promise.resolve(new Response(`#EXTM3U\n#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",NAME="English",LANGUAGE="en",URI="/api/hls?url=icarus-en.vtt"`, { status: 200 }));
    }
    if (url.includes('icarus-en.vtt')) {
      return Promise.resolve(new Response('WEBVTT\n\n00:00:02.000 --> 00:00:05.000\nIcarus stream caption', { status: 200 }));
    }
    if (url.includes('vault-shared.vtt')) {
      return Promise.resolve(new Response('WEBVTT\n\n00:00:02.000 --> 00:00:05.000\nVault watch caption', { status: 200 }));
    }
    return Promise.resolve(new Response('not found', { status: 404 }));
  });
  vi.stubGlobal('fetch', fetchMock);
  const view = render(<Player controlled subtitleTrackScope="watch" subtitleReferer="https://icarus-cdn.example/" srcKey="/api/hls?url=icarus-master.m3u8" tracks={[
    { src: '/api/hls?url=vault-shared.vtt', label: 'English', language: 'en' },
  ]} />);
  const video = view.container.querySelector('video')!;
  video.currentTime = 3;
  fireEvent.timeUpdate(video);

  expect(await screen.findByText('Icarus stream caption')).toBeInTheDocument();
  expect(screen.queryByText('Vault watch caption')).not.toBeInTheDocument();
  expect(fetchMock.mock.calls[0]?.[0]).toContain('ref=https%3A%2F%2Ficarus-cdn.example%2F');
  expect(fetchMock.mock.calls.some(([input]) => String(input).includes('vault-shared.vtt'))).toBe(false);
});

it('retries a proxied Shinpachi subtitle once with the subtitle host as referrer after a 403', async () => {
  const playlist = `/api/hls?url=${encodeURIComponent('https://video.example/master.m3u8')}&ref=${encodeURIComponent('https://video.example/watch')}`;
  const track = `/api/hls?url=${encodeURIComponent('https://subs.example/en.vtt')}&ref=${encodeURIComponent('https://video.example/watch')}`;
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('master.m3u8')) return Promise.resolve(new Response('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=900000\nvideo.m3u8', { status: 200 }));
    if (url.includes('en.vtt') && url.includes('ref=https%3A%2F%2Fvideo.example%2Fwatch')) return Promise.resolve(new Response('forbidden', { status: 403 }));
    if (url.includes('en.vtt') && url.includes('ref=https%3A%2F%2Fsubs.example%2F')) {
      return Promise.resolve(new Response('WEBVTT\n\n00:00:02.000 --> 00:00:05.000\nRecovered Shinpachi caption', { status: 200 }));
    }
    return Promise.resolve(new Response('not found', { status: 404 }));
  });
  vi.stubGlobal('fetch', fetchMock);
  const view = render(<Player controlled subtitleTrackScope="stream" subtitleReferer="https://video.example/watch" srcKey={playlist} tracks={[
    { src: track, label: 'English', language: 'en' },
  ]} />);
  const video = view.container.querySelector('video')!;
  video.currentTime = 3;
  fireEvent.timeUpdate(video);
  expect(await screen.findByText('Recovered Shinpachi caption')).toBeInTheDocument();
  expect(fetchMock.mock.calls.filter(([input]) => String(input).includes('en.vtt'))).toHaveLength(2);
});

it('shows the detected resolution and marks a single HLS rendition as the only quality', () => {
  render(<Player levels={[{ index: 0, label: '720p' }]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Player settings' }));
  expect(screen.getByText('720p · only quality')).toBeInTheDocument();
});

it('shows the selected stream as unavailable when its HLS playlist and stream metadata have no subtitles', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=900000\nvideo.m3u8', { status: 200 })));
  render(<Player controlled subtitleTrackScope="stream" srcKey="/api/hls?url=icarus-master.m3u8" tracks={[]} />);
  fireEvent.click(screen.getByRole('button', { name: 'Player settings' }));
  expect(await screen.findByRole('button', { name: /Unavailable on source/ })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Unavailable on source/ }));
  expect(await screen.findByRole('status')).toHaveTextContent(/unavailable on this source/i);
});

it('marks a subtitle request as failed and keeps other tracks selectable when its file errors', async () => {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
    const url = String(input);
    return Promise.resolve(url.includes('english')
      ? new Response('upstream unavailable', { status: 502 })
      : new Response('WEBVTT\n\n00:00:02.000 --> 00:00:04.000\nДругой текст', { status: 200 }));
  }));
  const { container } = render(<Player controlled tracks={[
    { src: '/subtitle/english', label: 'English', language: 'en' },
    { src: '/subtitle/japanese', label: 'Japanese', language: 'ja' },
  ]} />);
  const video = container.querySelector('video')!;
  video.currentTime = 3;
  fireEvent.click(screen.getByRole('button', { name: 'Player settings' }));
  const subtitleButton = await screen.findByRole('button', { name: /Subtitle failed to load/ });
  expect(subtitleButton).toBeInTheDocument();
  fireEvent.click(subtitleButton);
  expect(await screen.findByRole('alert')).toHaveTextContent(/HTTP 502/i);
  fireEvent.click(screen.getByRole('button', { name: 'Japanese' }));
  expect(await screen.findByText('Другой текст')).toBeInTheDocument();
});
