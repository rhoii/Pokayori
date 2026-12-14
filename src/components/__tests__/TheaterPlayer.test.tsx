import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { extractYouTubeId } from '@/lib/catalog/trailerFetcher';
import { CozyTheaterPlayer } from '@/components/player/CozyTheaterPlayer';
import { ShelfProvider } from '@/lib/store/shelfStore';

describe('Cozy Theater Player & YouTube Parsing', () => {
  it('extracts valid 11-char YouTube IDs and rejects unsafe URLs', () => {
    expect(extractYouTubeId('Iwr1aLEDpe4')).toBe('Iwr1aLEDpe4');
    expect(extractYouTubeId('https://www.youtube.com/watch?v=Iwr1aLEDpe4&t=10s')).toBe(
      'Iwr1aLEDpe4'
    );
    expect(extractYouTubeId('https://youtu.be/ByXuk9QqQkk')).toBe('ByXuk9QqQkk');
    expect(extractYouTubeId('javascript:alert(1)')).toBeNull();
    expect(extractYouTubeId('https://evil.example/watch?v=Iwr1aLEDpe4')).toBeNull();
  });

  it('switches between Official YouTube and Local Video modes and toggles Dim Lights', () => {
    render(
      <ShelfProvider>
        <CozyTheaterPlayer initialTrailerId="Iwr1aLEDpe4" />
      </ShelfProvider>
    );

    expect(screen.getByTitle(/Pokayori Cozy Theater/i)).toBeInTheDocument();

    const localTab = screen.getByRole('tab', { name: /Local Video File/i });
    fireEvent.click(localTab);
    expect(screen.getByText(/Watch your own video files in Pokayori/i)).toBeInTheDocument();

    const dimBtn = screen.getByRole('button', { name: /Dim Lights/i });
    fireEvent.click(dimBtn);
    expect(screen.getByRole('button', { name: /Lights On/i })).toBeInTheDocument();
  });
});
