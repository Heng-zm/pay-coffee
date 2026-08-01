import { fireEvent, render, screen, within } from '@testing-library/react';
import PaymentButtons from './PaymentButtons';

jest.mock('../config/config', () => ({
  __esModule: true,
  default: {
    payment: {
      aba: { url: 'abamobile://pay' },
      acleda: { fullUrl: 'https://example.com/acleda' },
      wing: { url: 'wingbank://pay' },
    },
    assets: {
      getImageUrl: () => '',
    },
  },
}));

let launchedHref = '';
let anchorClickSpy;

beforeEach(() => {
  launchedHref = '';
  anchorClickSpy = jest
    .spyOn(HTMLAnchorElement.prototype, 'click')
    .mockImplementation(function mockAnchorClick() {
      launchedHref = this.href;
    });
});

afterEach(() => {
  anchorClickSpy.mockRestore();
});

test('launches the URL and opens a minimal drawer from one click', () => {
  const onPaymentStart = jest.fn();
  render(<PaymentButtons onPaymentStart={onPaymentStart} />);

  fireEvent.click(screen.getByRole('button', { name: /open ABA payment app/i }));

  const dialog = screen.getByRole('dialog', { name: /ABA/i });
  expect(dialog).toBeInTheDocument();
  expect(within(dialog).getByText('abamobile://pay')).toBeInTheDocument();
  expect(within(dialog).queryByRole('button')).not.toBeInTheDocument();
  expect(screen.queryByText(/being launched automatically/i)).not.toBeInTheDocument();
  expect(screen.queryByText(/current window/i)).not.toBeInTheDocument();
  expect(anchorClickSpy).toHaveBeenCalledTimes(1);
  expect(launchedHref).toBe('abamobile://pay');
  expect(onPaymentStart).toHaveBeenCalledWith({ method: 'ABA', url: 'abamobile://pay' });
});

test('closes the drawer with one tap on the sheet', () => {
  render(<PaymentButtons />);

  fireEvent.click(screen.getByRole('button', { name: /open ABA payment app/i }));
  const dialog = screen.getByRole('dialog', { name: /ABA/i });

  fireEvent.pointerDown(dialog, { pointerId: 1, button: 0, clientY: 100 });
  fireEvent.pointerUp(dialog, { pointerId: 1, button: 0, clientY: 104 });

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(anchorClickSpy).toHaveBeenCalledTimes(1);
});

test('closes the drawer after a downward swipe', () => {
  render(<PaymentButtons />);

  fireEvent.click(screen.getByRole('button', { name: /open ABA payment app/i }));
  const dialog = screen.getByRole('dialog', { name: /ABA/i });

  fireEvent.pointerDown(dialog, { pointerId: 2, button: 0, clientY: 100 });
  fireEvent.pointerMove(dialog, { pointerId: 2, clientY: 205 });
  fireEvent.pointerUp(dialog, { pointerId: 2, button: 0, clientY: 205 });

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('closes the drawer with one tap on the backdrop', () => {
  render(<PaymentButtons />);

  fireEvent.click(screen.getByRole('button', { name: /open ABA payment app/i }));
  const dialog = screen.getByRole('dialog', { name: /ABA/i });
  const backdrop = dialog.parentElement?.parentElement;

  fireEvent.pointerDown(backdrop);

  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('does not launch bank URLs while offline', () => {
  render(<PaymentButtons isOnline={false} />);

  const abaButton = screen.getByRole('button', { name: /pay with ABA: offline/i });
  expect(abaButton).toBeDisabled();

  fireEvent.click(abaButton);

  expect(anchorClickSpy).not.toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
