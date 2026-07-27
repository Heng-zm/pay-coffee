import React from 'react';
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

beforeAll(() => {
  window.matchMedia = window.matchMedia || (() => ({
    matches: false,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }));
});

beforeEach(() => {
  jest.useFakeTimers();
  sendWebsiteOpenNotification.mockClear();
  fetchSupporters.mockClear();
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: true,
  });
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test('renders the QR code and supporter list', () => {
  render(<App />);

  expect(screen.getByAltText(/KHQR payment QR code/i)).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /Supporters/i })).toBeInTheDocument();
});

test('starts the visit workflow once inside React Strict Mode', async () => {
  render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );

  await act(async () => {
    jest.advanceTimersByTime(800);
    await Promise.resolve();
  });

  expect(sendWebsiteOpenNotification).toHaveBeenCalledTimes(1);
});

test('waits until the browser comes online before notifying', async () => {
  Object.defineProperty(window.navigator, 'onLine', {
    configurable: true,
    value: false,
  });

  render(<App />);

  await act(async () => {
    jest.advanceTimersByTime(1000);
    await Promise.resolve();
  });
  expect(sendWebsiteOpenNotification).not.toHaveBeenCalled();

  act(() => window.dispatchEvent(new Event('online')));
  await act(async () => {
    jest.advanceTimersByTime(800);
    await Promise.resolve();
  });

  expect(sendWebsiteOpenNotification).toHaveBeenCalledTimes(1);
});
