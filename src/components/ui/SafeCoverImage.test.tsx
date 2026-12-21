import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SafeCoverImage } from './SafeCoverImage';

describe('cover image recovery', () => {
  it('falls back when an image request stalls', () => {
    vi.useFakeTimers();
    try {
      render(<SafeCoverImage src="https://example.com/stalled.jpg" alt="Story" priority />);
      act(() => { vi.advanceTimersByTime(15000); });
      expect(screen.getByRole('img', { name: 'Story' })).toBeInTheDocument();
      expect(screen.queryByAltText('Story')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it('tries the supplied original once, then falls back and resets for a new cover', () => {
    const original = 'https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/test.jpg';
    const { rerender } = render(<SafeCoverImage src={original} alt="Story" variant="thumbnail" />);
    const image = screen.getByAltText('Story');
    expect(image.getAttribute('src')).toContain('/medium/');
    fireEvent.error(image);
    expect(screen.getByAltText('Story')).toHaveAttribute('src', original);
    fireEvent.error(screen.getByAltText('Story'));
    expect(screen.getByRole('img', { name: 'Story' })).toBeInTheDocument();
    rerender(<SafeCoverImage src="https://example.com/new.jpg" alt="Story" />);
    expect(screen.getByAltText('Story')).toHaveAttribute('src', 'https://example.com/new.jpg');
  });

  it('uses the cover when a banner fails and stops after the cover fails', () => {
    render(<SafeCoverImage src="https://example.com/banner.jpg"
      fallbackSrc="https://example.com/cover.jpg" alt="Story" />);
    fireEvent.error(screen.getByAltText('Story'));
    expect(screen.getByAltText('Story')).toHaveAttribute('src', 'https://example.com/cover.jpg');
    fireEvent.error(screen.getByAltText('Story'));
    expect(screen.getByRole('img', { name: 'Story' })).toBeInTheDocument();
  });
});
