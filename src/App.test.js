import { act, render, screen, waitFor } from '@testing-library/react';
import App from './App';

beforeEach(() => {
  jest.useFakeTimers();
  window.localStorage.clear();
  window.sessionStorage.clear();

  global.fetch = jest.fn((url) => {
    if (String(url).includes('/api/supporters')) {
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ supporters: [] }),
      });
    }

    return Promise.resolve({
      ok: true,
      json: () => Promise.resolve({ ok: true, stored: true, sent: true }),
    });
  });
});

afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  jest.clearAllMocks();
});

test('sends a website visit to the Python backend', async () => {
  render(<App />);

  act(() => {
    jest.advanceTimersByTime(900);
  });

  await waitFor(() => {
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/website\/visit$/),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  const visitCall = global.fetch.mock.calls.find(([url]) => String(url).endsWith('/api/website/visit'));
  const payload = JSON.parse(visitCall[1].body);
  expect(payload.event).toBe('website_visit');
  expect(payload.url).toEqual(expect.any(String));
});

test('loads supporters from the backend', async () => {
  render(<App />);
  expect(await screen.findByText(/Supporters/i)).toBeInTheDocument();

  await waitFor(() => {
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/api\/supporters\?limit=/),
      expect.objectContaining({ method: 'GET' }),
    );
  });
});
