import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { ShelfBookmarkButton } from './ShelfBookmarkButton';

function Example() {
  const [saved, setSaved] = useState(false);
  return <ShelfBookmarkButton title="Look Back" saved={saved} onClick={() => setSaved(!saved)} />;
}

it('toggles the accessible bookmark and saved tooltip', () => {
  render(<Example />);
  const button = screen.getByRole('button', { name: 'Save Look Back to My Shelf' });
  expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(button.querySelector('svg')).toHaveAttribute('fill', 'none');
  fireEvent.click(button);
  const saved = screen.getByRole('button', { name: 'Remove Look Back from My Shelf' });
  expect(saved).toHaveAttribute('aria-pressed', 'true');
  expect(saved).toHaveAttribute('data-tooltip', 'Saved to My Shelf');
  expect(saved.querySelector('svg')).toHaveAttribute('fill', 'currentColor');
  fireEvent.click(saved);
  expect(screen.getByRole('button', { name: 'Save Look Back to My Shelf' })).toBeTruthy();
});
