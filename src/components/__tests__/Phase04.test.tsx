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

    expect(screen.getByText(/Continue the Story Bridge/i)).toBeInTheDocument();
    expect(screen.getByText(/Manga Chapter 61/i)).toBeInTheDocument();
    expect(screen.getByText(/In This Story World/i)).toBeInTheDocument();
    expect(screen.getByText(/Same Cozy Vibe Across Mediums/i)).toBeInTheDocument();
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

    expect(screen.queryByText(/Continue the Story Bridge/i)).not.toBeInTheDocument();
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
    expect(screen.getByText(/1 \/ 25 eps/i)).toBeInTheDocument();
  });
});
