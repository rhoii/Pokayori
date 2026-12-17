import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ServerSelector } from './ServerSelector';

describe('ServerSelector', () => {
  it('renders providers with format, status, latency, and handles selection while disabling unavailable ones', () => {
    const onSelect = vi.fn();
    render(
      <ServerSelector
        selectedId="cinepro"
        onSelect={onSelect}
        options={[
          { id: 'cinepro', name: 'CinePro Core', format: 'HLS', status: 'healthy', latencyMs: 88 },
          { id: 'bingebang', name: 'BingeBang', format: 'Embed', status: 'healthy' },
          { id: 'offline', name: 'Offline Mirror', format: 'MP4', status: 'unavailable' },
        ]}
      />
    );

    expect(screen.getByText('CinePro Core')).toBeTruthy();
    expect(screen.getByText('88ms')).toBeTruthy();
    expect(screen.getByText('Temporarily unavailable')).toBeTruthy();

    const offlineBtn = screen.getByRole('button', { name: /Offline Mirror/i });
    expect(offlineBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /BingeBang/i }));
    expect(onSelect).toHaveBeenCalledWith('bingebang');
  });

  it('displays concise switching status when switchingId is active', () => {
    render(
      <ServerSelector
        selectedId="cinepro"
        switchingId="bingebang"
        onSelect={() => {}}
        options={[
          { id: 'cinepro', name: 'CinePro Core', format: 'HLS', status: 'healthy' },
          { id: 'bingebang', name: 'BingeBang', format: 'Embed', status: 'healthy' },
        ]}
      />
    );

    expect(screen.getByRole('status')).toHaveTextContent(/Switching streaming server/i);
  });
});
