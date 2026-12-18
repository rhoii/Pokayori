import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ThemeProvider } from '@/components/layout/ThemeProvider';
import { ShelfProvider } from '@/lib/store/shelfStore';
import { SettingsClient } from './SettingsClient';
import { loadPlayerPrefs } from '@/lib/media/playerPrefs';
import { loadReaderPrefs } from '@/lib/manga/readerPrefs';
import { dismissRecommendation, getDismissedIds, getViewHistory, recordStoryView } from '@/lib/store/personalization';
import { CURATED_STORIES } from '@/data/curatedCatalog';

function renderSettings() {
  return render(
    <ThemeProvider>
      <ShelfProvider>
        <SettingsClient />
      </ShelfProvider>
    </ThemeProvider>
  );
}

describe('SettingsClient', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('switches themes and persists playback & subtitle preferences with live preview', () => {
    renderSettings();

    fireEvent.click(screen.getByRole('button', { name: /Sunlit Paper/i }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('sunlit-paper');
    expect(localStorage.getItem('pokayori_theme')).toBe('sunlit-paper');

    fireEvent.click(screen.getAllByRole('tab', { name: /Playback/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: '1.5x' }));
    fireEvent.click(screen.getByRole('switch', { name: /Autoplay on load/i }));
    fireEvent.change(screen.getByLabelText('Subtitle text size'), { target: { value: '26' } });

    const saved = loadPlayerPrefs();
    expect(saved.speed).toBe(1.5);
    expect(saved.autoplay).toBe(true);
    expect(saved.subStyle.size).toBe(26);
    expect(screen.getByText('26px')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('tab', { name: /Reading/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Full/i }));
    expect(loadReaderPrefs().width).toBe('full');
  });

  it('clears viewing history and dismissed recommendations', () => {
    recordStoryView(CURATED_STORIES[0]);
    dismissRecommendation(CURATED_STORIES[1].id);

    renderSettings();
    fireEvent.click(screen.getAllByRole('tab', { name: /Library & History/i })[0]);

    fireEvent.click(screen.getByRole('button', { name: /Clear view history/i }));
    expect(getViewHistory()).toHaveLength(0);

    fireEvent.click(screen.getByRole('button', { name: /Reset dismissed recommendations/i }));
    expect(getDismissedIds().size).toBe(0);
  });

  it('uses an inline confirmation before resetting preferences to defaults', () => {
    renderSettings();

    fireEvent.click(screen.getAllByRole('tab', { name: /Playback/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: '2x' }));
    expect(loadPlayerPrefs().speed).toBe(2);

    fireEvent.click(screen.getAllByRole('tab', { name: /Data Management/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: /Reset preferences/i }));
    expect(screen.getByRole('button', { name: /Confirm reset/i })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Confirm reset/i }));
    expect(loadPlayerPrefs().speed).toBe(1);
    expect(document.documentElement.getAttribute('data-theme')).toBe('midnight-lamp');
  });

  it('shows a clear validation error when importing malformed JSON backup', async () => {
    renderSettings();
    fireEvent.click(screen.getAllByRole('tab', { name: /Data Management/i })[0]);

    const file = new File(['{not-valid-json'], 'bad.json', { type: 'application/json' });
    Object.defineProperty(file, 'text', { value: async () => '{not-valid-json' });
    const input = screen.getByLabelText('Import Pokayori backup JSON');
    fireEvent.change(input, { target: { files: [file] } });

    expect(await screen.findByRole('alert')).toHaveTextContent(/valid JSON backup/i);
  });
});
