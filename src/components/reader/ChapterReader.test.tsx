import React from 'react';
import { act, render, fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ChapterReader } from './ChapterReader';

it('retries only the failed image with backoff before offering a manual retry', () => {
  vi.useFakeTimers();
  try {
    render(<ChapterReader storyId="retry-test" />);
    fireEvent.change(screen.getByLabelText('Image links'), { target: { value: 'https://example.org/1.jpg\nhttps://example.org/2.jpg' } });
    fireEvent.click(screen.getByText('Load pages'));
    fireEvent.error(screen.getByAltText('Page 1'));
    act(() => { vi.advanceTimersByTime(600); });
    fireEvent.error(screen.getByAltText('Page 1'));
    act(() => { vi.advanceTimersByTime(1200); });
    fireEvent.error(screen.getByAltText('Page 1'));
    expect(screen.getByRole('button', { name: 'Retry page 1' })).toBeTruthy();
    expect(screen.getByAltText('Page 2')).toHaveAttribute('src', 'https://example.org/2.jpg');
    fireEvent.click(screen.getByRole('button', { name: 'Retry page 1' }));
    expect(screen.getByAltText('Page 1')).toHaveAttribute('src', 'https://example.org/1.jpg');
  } finally {
    vi.useRealTimers();
  }
});

it('rejects insecure sources and loads HTTPS pages in supplied order', () => {
  render(<ChapterReader storyId="example" />);
  const input = screen.getByLabelText('Image links');
  const load = screen.getByText('Load pages');
  fireEvent.change(input, { target: { value: 'http://example.org/a' } });
  fireEvent.click(load);
  expect(screen.getByRole('alert')).toBeTruthy();
  fireEvent.change(input, { target: { value: 'https://example.org/b\nhttps://example.org/a' } });
  fireEvent.click(load);
  expect(screen.getByAltText('Page 1')).toHaveAttribute('src', 'https://example.org/b');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('orders local pages numerically and releases files on close', () => {
  const revoke = vi.fn();
  vi.stubGlobal('URL', { createObjectURL: (file: File) => 'blob:' + file.name, revokeObjectURL: revoke });
  try {
    const { unmount } = render(<ChapterReader storyId="test" />);
    const files = ['10.jpg', '2.jpg'].map(name => new File([], name));
    fireEvent.change(screen.getByLabelText('Choose chapter images'), { target: { files } });
    expect(screen.getByAltText('Page 1')).toHaveAttribute('src', 'blob:2.jpg');
    unmount();
    expect(revoke).toHaveBeenCalledTimes(2);
  } finally {
    vi.unstubAllGlobals();
  }
});
