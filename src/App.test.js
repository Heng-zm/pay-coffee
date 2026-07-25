import { act, render, screen } from '@testing-library/react';
import App from './App';
import { sendWebsiteOpenNotification } from './services/telegramVisitService';
import { fetchSupporters } from './services/backendService';

jest.mock('./services/telegramVisitService', () => ({
  sendWebsiteOpenNotification: jest.fn(() => Promise.resolve(true)),
}));

jest.mock('./services/backendService', () => ({
  fetchSupporters: jest.fn(() => Promise.resolve([])),
  readSupporterCache: jest.fn(() => []),
}));

beforeEach(() => {
  jest.useFakeTimers();
  sendWebsiteOpenNotification.mockClear();
  fetchSupporters.mockClear();
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('renders the supporter list without backend status controls or online badge', () => {
  render(<App />);

  expect(screen.getByAltText(/Payment QR code/i)).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /Supporters/i })).toBeInTheDocument();
  expect(screen.queryByText(/^Online$/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/Live from backend/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/Unable to refresh supporters/i)).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Refresh supporters/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Try again/i })).not.toBeInTheDocument();
});

test('starts the encrypted visit notification workflow', () => {
  render(<App />);

  act(() => {
    jest.advanceTimersByTime(800);
  });

  expect(sendWebsiteOpenNotification).toHaveBeenCalledTimes(1);
});
