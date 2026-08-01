import { fireEvent, render, screen } from '@testing-library/react';
import QRCode from './QRCode';

jest.mock('../config/config', () => ({
  __esModule: true,
  default: {
    assets: {
      getImageUrl: () => '/qr.png',
    },
  },
}));

test('shows a safe fallback when the QR image cannot load', () => {
  render(<QRCode />);

  fireEvent.error(screen.getByAltText(/KHQR payment QR code/i));

  expect(
    screen.getByRole('img', { name: /KHQR image is not configured/i }),
  ).toBeInTheDocument();
});
