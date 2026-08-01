import { act, render, screen } from '@testing-library/react';
import Timer from './Timer';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('expires once without announcing every tick', () => {
  const onExpired = jest.fn();
  render(<Timer initialTime="00:02" onExpired={onExpired} />);

  expect(screen.getByRole('timer')).toHaveAttribute('aria-live', 'off');

  act(() => jest.advanceTimersByTime(2500));

  expect(screen.getByText('Expired')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Countdown expired.');
  expect(onExpired).toHaveBeenCalledTimes(1);
});

test('notifies once when initialized at zero', () => {
  const onExpired = jest.fn();
  render(<Timer initialTime="00:00" onExpired={onExpired} />);

  expect(screen.getByText('Expired')).toBeInTheDocument();
  expect(onExpired).toHaveBeenCalledTimes(1);

  act(() => jest.advanceTimersByTime(2000));
  expect(onExpired).toHaveBeenCalledTimes(1);
});

test('does not restart when the callback identity changes', () => {
  const firstCallback = jest.fn();
  const secondCallback = jest.fn();
  const { rerender } = render(<Timer initialTime="00:02" onExpired={firstCallback} />);

  act(() => jest.advanceTimersByTime(1000));
  rerender(<Timer initialTime="00:02" onExpired={secondCallback} />);
  act(() => jest.advanceTimersByTime(1100));

  expect(firstCallback).not.toHaveBeenCalled();
  expect(secondCallback).toHaveBeenCalledTimes(1);
});
