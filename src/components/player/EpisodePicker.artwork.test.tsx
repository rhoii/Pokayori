import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EpisodePicker } from './EpisodePicker';

describe('episode artwork', () => {
  it.each([false, true])('tries a verified fallback once in sidebar=%s', (sidebar) => {
    render(<EpisodePicker sidebar={sidebar} episode={1} season={1} watchStates={{}}
      onSelect={vi.fn()} onToggleWatched={vi.fn()}
      episodes={[{ number: 1, title: 'Pilot', airDate: null,
        image: 'https://example.org/tvdb.jpg', fallbackImage: 'https://example.org/tmdb.jpg' }]} />);
    const button = screen.getByRole('button', { name: 'Episode 1, Pilot' });
    const first = button.querySelector('img')!;
    expect(first).toHaveAttribute('loading', 'lazy');
    fireEvent.error(first);
    expect(button.querySelector('img')).toHaveAttribute('src', 'https://example.org/tmdb.jpg');
    fireEvent.error(button.querySelector('img')!);
    expect(screen.getByRole('img', { name: 'No image for episode 1' })).toBeInTheDocument();
    expect(button.querySelector('[role="img"]')?.textContent).toBe('');
    expect(button).toHaveAttribute('aria-pressed', 'true');
  });
});
