import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import config from '../config/config';
import { fetchSupporters, readSupporterCache } from '../services/backendService';
import DonationsList from './DonationsList';

jest.mock('../config/config', () => ({
  __esModule: true,
  default: {
    app: {
      showSupporters: true,
      supporters: [],
      supportersRefreshMs: 60000,
      maxSupporters: 100,
    },
  },
}));

jest.mock('../services/backendService', () => ({
  fetchSupporters: jest.fn(),
  readSupporterCache: jest.fn(),
}));

beforeEach(() => {
  fetchSupporters.mockReset();
  readSupporterCache.mockReset();
  readSupporterCache.mockReturnValue([]);
  config.app.showSupporters = true;
  config.app.supporters = [];
  config.app.supportersRefreshMs = 60000;
  config.app.maxSupporters = 100;
});

test('uses the safe refresh default for an invalid configured interval', () => {
  config.app.supportersRefreshMs = 'invalid';
  fetchSupporters.mockResolvedValue([]);
  const intervalSpy = jest.spyOn(window, 'setInterval');

  const { unmount } = render(<DonationsList />);

  expect(intervalSpy).toHaveBeenCalledWith(expect.any(Function), 60000);

  unmount();
  intervalSpy.mockRestore();
});

test('falls back to cached supporters for a malformed API response', async () => {
  const cachedSupporter = { id: 'cached', name: 'Cached Supporter', amount: 5, currency: 'USD' };
  readSupporterCache.mockReturnValue([cachedSupporter]);
  fetchSupporters.mockResolvedValue({ data: [] });

  render(<DonationsList />);

  expect(screen.getByText('Cached Supporter')).toBeInTheDocument();
  await waitFor(() => expect(fetchSupporters).toHaveBeenCalledTimes(1));
  expect(screen.getByText('Cached Supporter')).toBeInTheDocument();
});

test('calculates count and totals before applying the display limit', async () => {
  config.app.maxSupporters = 2;
  fetchSupporters.mockResolvedValue([
    { id: '1', name: 'One', amount: 10, currency: 'USD' },
    { id: '2', name: 'Two', amount: 20, currency: 'USD' },
    { id: '3', name: 'Three', amount: 30, currency: 'USD' },
  ]);

  render(<DonationsList />);

  const summary = await screen.findByLabelText(/Supporter summary: 3 supporters, \$60\.00/i);
  expect(within(summary).getByText('3')).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')).toHaveLength(2);
});

test('preserves backend order when currencies are mixed', async () => {
  fetchSupporters.mockResolvedValue([
    { id: 'usd', name: 'USD First', amount: 100, currency: 'USD' },
    { id: 'khr', name: 'KHR Second', amount: 10000, currency: 'KHR' },
  ]);

  render(<DonationsList />);

  const items = await screen.findAllByRole('listitem');
  expect(within(items[0]).getByText('USD First')).toBeInTheDocument();
  expect(within(items[1]).getByText('KHR Second')).toBeInTheDocument();
});

test('animates the supporter list in the current scroll direction', async () => {
  fetchSupporters.mockResolvedValue(Array.from({ length: 8 }, (_, index) => ({
    id: String(index + 1),
    name: `Supporter ${index + 1}`,
    amount: 80 - index,
    currency: 'USD',
  })));

  render(<DonationsList />);

  const list = await screen.findByRole('list');
  Object.defineProperties(list, {
    clientHeight: { configurable: true, value: 180 },
    scrollHeight: { configurable: true, value: 420 },
    scrollTop: { configurable: true, writable: true, value: 0 },
  });

  list.scrollTop = 70;
  fireEvent.scroll(list);

  expect(list).toHaveClass('is-scrolling', 'has-scrolled', 'has-more');
  expect(list).toHaveAttribute('data-scroll-direction', 'down');
  await waitFor(() => {
    expect(within(list).getAllByRole('listitem')[0]).toHaveClass('is-scroll-visible');
  });
});
