import React from 'react';
import { render, fireEvent, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ChapterReader } from './ChapterReader';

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
