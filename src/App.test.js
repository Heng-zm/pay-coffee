import { act, render, screen } from '@testing-library/react';
import App from './App';
import { sendWebsiteOpenNotification } from './services/telegramVisitService';
import { fetchSupporters } from './services/backendService';

jest.mock('./config/config', () => ({
  __esModule: true,
  default: {
    app: {
      showSupporters: true,
      supporters: [],
      supportersRefreshMs: 60000,
      maxSupporters: 100,
    },
    assets: {
      getImageUrl: (key) => (key === 'qr' ? '/qr.png' : ''),
    },
    payment: {
      aba: { url: '' },
      acleda: { fullUrl: '' },
      wing: { url: '' },
    },
    social: {},
  },
  validateConfig: jest.fn(() => true),
}));

jest.mock('./services/telegramVisitService', () => ({
  sendWebsiteOpenNotification: jest.fn(() => Promise.resolve(true)),
}));

jest.mock('./services/backendService', () => ({
  fetchSupporters: jest.fn(() => Promise.resolve([])),
  readSupporterCache: jest.fn(() => []),
}));

let intersectionCallback;
let observedElement;

class MockIntersectionObserver {
  constructor(callback) {
    intersectionCallback = callback;
  }

  observe(element) {
    observedElement = element;
  }

  disconnect() {}
}

beforeEach(() => {
  jest.useFakeTimers();
  window.IntersectionObserver = MockIntersectionObserver;
  window.requestIdleCallback = (callback) => window.setTimeout(callback, 0);
  window.cancelIdleCallback = (id) => window.clearTimeout(id);
  intersectionCallback = undefined;
  observedElement = undefined;
  sendWebsiteOpenNotification.mockClear();
  fetchSupporters.mockClear();
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  delete window.IntersectionObserver;
  delete window.requestIdleCallback;
  delete window.cancelIdleCallback;
});

const revealDeferredSections = async () => {
  await act(async () => {
    intersectionCallback?.([{ isIntersecting: true }]);
    jest.advanceTimersByTime(0);
    await Promise.resolve();
  });
};

test('observes the supporter slot instead of the already-visible payment area', async () => {
  render(<App />);

  expect(screen.getByAltText(/KHQR payment QR code/i)).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: /Supporters/i })).not.toBeInTheDocument();
  expect(observedElement).toHaveClass('deferred-supporters-slot');

  await revealDeferredSections();

  expect(await screen.findByRole('heading', { name: /Supporters/i })).toBeInTheDocument();
});

test('starts the encrypted visit notification workflow once', () => {
  render(<App />);

  act(() => {
    jest.advanceTimersByTime(800);
  });

  expect(sendWebsiteOpenNotification).toHaveBeenCalledTimes(1);
});
