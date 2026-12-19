import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StoryHubClient } from '../story/StoryHubClient';
import { ShelfProvider } from '@/lib/store/shelfStore';
import { getStoryDetail } from '@/lib/catalog/catalog';

describe('Phase 04 — Unified Story Hub & Continue Bridge', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders Continue the Story bridge and sibling formats for connected franchises', () => {
    const detail = getStoryDetail('frieren-anime');
    expect(detail).not.toBeNull();

    render(
      <ShelfProvider>
        <StoryHubClient detail={detail!} />
      </ShelfProvider>
    );

    expect(screen.getByText('From Screen to Page')).toBeInTheDocument();
    expect(screen.getByText(/Manga Chapter 61/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Read chapter 61/i })).toHaveAttribute('href', '/story/frieren-manga?open=1');
    expect(screen.getByRole('link', { name: 'Start watching' })).toHaveAttribute('href', '/story/frieren-anime?open=1');
    expect(screen.queryByLabelText('Cozy Theater Player')).toBeNull();
    expect(screen.getByText(/More like Frieren/i)).toBeInTheDocument();
  });

  it('shows manga details before opening the reader', () => {
    const detail = getStoryDetail('frieren-manga')!;
    render(<ShelfProvider><StoryHubClient detail={detail} /></ShelfProvider>);
    expect(screen.getByRole('link', { name: 'Start reading' })).toHaveAttribute('href', '/story/frieren-manga?open=1');
    expect(screen.queryByLabelText('Chapter reader')).toBeNull();
    expect(screen.getByText('From Page to Screen')).toBeInTheDocument();
    expect(screen.queryByText(/Ongoing ch/)).toBeNull();
  });

  it('cleanly omits the bridge section for standalone titles and rejects unsafe URLs', () => {
    const detail = getStoryDetail('parasite-movie');
    expect(detail).not.toBeNull();

    const unsafeDetail = {
      ...detail!,
      story: {
        ...detail!.story,
        externalLinks: [
          ...detail!.story.externalLinks,
          { label: 'Bad Link', url: 'javascript:alert(1)', kind: 'info' as const },
        ],
      },
    };

    render(
      <ShelfProvider>
        <StoryHubClient detail={unsafeDetail} />
      </ShelfProvider>
    );

    expect(screen.queryByText(/Continue the story/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Bad Link')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View on Letterboxd/i })).toHaveAttribute(
      'rel',
      'noopener noreferrer'
    );
  });

  it('lets users add to shelf and increment progress directly from the Story Hub', () => {
    const detail = getStoryDetail('solo-leveling-anime')!;
    render(
      <ShelfProvider>
        <StoryHubClient detail={detail} />
      </ShelfProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Add to My Shelf/i }));
    expect(screen.getByText(/On Your Shelf/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Increase progress/i }));
    expect(screen.getByText(/1 \/ 12 eps/i)).toBeInTheDocument();
  });
});
