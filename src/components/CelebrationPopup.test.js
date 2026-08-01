import { act, render, screen } from '@testing-library/react';
import CelebrationPopup from './CelebrationPopup';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('auto-closes after the configured delay', () => {
  const onClose = jest.fn();

  render(
    <CelebrationPopup
      open
      onClose={onClose}
      autoCloseMs={1000}
    />,
  );

  expect(screen.getByRole('dialog', { name: /thank you so much/i })).toBeInTheDocument();

  act(() => jest.advanceTimersByTime(1000));
  expect(onClose).toHaveBeenCalledTimes(1);
});
