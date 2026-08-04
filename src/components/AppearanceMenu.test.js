import { fireEvent, render, screen } from '@testing-library/react';
import AppearanceMenu from './AppearanceMenu';

const renderMenu = (overrides = {}) => {
  const props = {
    theme: 'system',
    animationTheme: 'money',
    onThemeChange: jest.fn(),
    onAnimationThemeChange: jest.fn(),
    onPreviewCelebration: jest.fn(),
    ...overrides,
  };

  render(<AppearanceMenu {...props} />);
  return props;
};

test('changes theme and animation preferences', () => {
  const { onThemeChange, onAnimationThemeChange } = renderMenu();

  fireEvent.click(screen.getByRole('button', { name: /open appearance settings/i }));
  expect(screen.getByRole('dialog', { name: /appearance settings/i })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /dark/i }));
  fireEvent.click(screen.getByRole('button', { name: /snow/i }));

  expect(onThemeChange).toHaveBeenCalledWith('dark');
  expect(onAnimationThemeChange).toHaveBeenCalledWith('snow');
});

test('closes the portalled appearance dialog using its close button', () => {
  renderMenu();

  fireEvent.click(screen.getByRole('button', { name: /open appearance settings/i }));
  fireEvent.click(screen.getByRole('button', { name: /close appearance settings/i }));

  expect(screen.queryByRole('dialog', { name: /appearance settings/i })).not.toBeInTheDocument();
});

test('closes the dialog when Escape is pressed', () => {
  renderMenu();

  fireEvent.click(screen.getByRole('button', { name: /open appearance settings/i }));
  fireEvent.keyDown(document, { key: 'Escape' });

  expect(screen.queryByRole('dialog', { name: /appearance settings/i })).not.toBeInTheDocument();
});
