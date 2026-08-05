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

let intersectionCallback;
let originalGeolocation;

class MockIntersectionObserver {
  constructor(callback) {
    intersectionCallback = callback;
  }

  observe() {}

  disconnect() {}
}

beforeEach(() => {
  jest.useFakeTimers();
  originalGeolocation = window.navigator.geolocation;
  Object.defineProperty(window.navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition: jest.fn() },
  });
  window.IntersectionObserver = MockIntersectionObserver;
  window.requestIdleCallback = (callback) => window.setTimeout(callback, 0);
  window.cancelIdleCallback = (id) => window.clearTimeout(id);
  sendWebsiteOpenNotification.mockClear();
  fetchSupporters.mockClear();
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  delete window.IntersectionObserver;
  delete window.requestIdleCallback;
  delete window.cancelIdleCallback;
  Object.defineProperty(window.navigator, 'geolocation', {
    configurable: true,
    value: originalGeolocation,
  });
});

const revealDeferredSections = async () => {
  await act(async () => {
    intersectionCallback?.([{ isIntersecting: true }]);
    jest.runOnlyPendingTimers();
    await Promise.resolve();
  });
};

test('defers the supporter list until the payment area becomes visible', async () => {
  render(<App />);

  expect(screen.getByAltText(/Payment QR code/i)).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /Supporters/i })).not.toBeInTheDocument();

  await revealDeferredSections();

  expect(await screen.findByRole('heading', { name: /Supporters/i })).toBeInTheDocument();
});

test('starts the privacy-safe visit notification workflow once', () => {
  render(<App />);

  act(() => {
    jest.advanceTimersByTime(800);
  });

  expect(sendWebsiteOpenNotification).toHaveBeenCalledTimes(1);
});

test('uses automatic system appearance without a manual Appearance button', () => {
  render(<App />);

  expect(screen.queryByRole('button', { name: /appearance/i })).not.toBeInTheDocument();
  expect(document.documentElement.dataset.themePreference).toBe('system');
});

test('does not request the visitor location', () => {
  render(<App />);

  expect(window.navigator.geolocation.getCurrentPosition).not.toHaveBeenCalled();
});
