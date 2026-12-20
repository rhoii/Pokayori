import React, { useRef } from 'react';
import { afterEach, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { VideoControls } from './VideoControls';
import { loadPlayerPrefs } from '@/lib/media/playerPrefs';

function Player() {
  const video = useRef<HTMLVideoElement>(null);
  const container = useRef<HTMLDivElement>(null);
  return <div ref={container}>
    <video ref={video} />
    <VideoControls videoRef={video} containerRef={container} levels={[]} quality={-1}
      onQualityChange={() => {}} speed={1} onSpeedChange={() => {}} tracks={[]} />
  </div>;
}

afterEach(() => localStorage.clear());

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
