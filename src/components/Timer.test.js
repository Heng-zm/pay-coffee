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
  expect(onExpired).toHaveBeenCalledTimes(1);
});
