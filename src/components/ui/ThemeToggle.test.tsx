import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ThemeToggle, toggleTheme } from './ThemeToggle';

const root = document.documentElement;
beforeEach(() => root.classList.add('dark'));
afterEach(() => {
  Reflect.deleteProperty(document, 'startViewTransition');
  vi.restoreAllMocks();
});

test('switches at once where the browser has no view transitions, and saves the choice', async () => {
  render(<ThemeToggle />);
  await userEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }));
  expect(root).not.toHaveClass('dark');
  expect(localStorage.getItem('theme')).toBe('light');
  await userEvent.click(await screen.findByRole('button', { name: 'Switch to dark theme' }));
  expect(root).toHaveClass('dark');
});

test('a second press while the ink runs skips to the end and keeps the new theme', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  let finish = () => {};
  const skipTransition = vi.fn();
  Object.assign(document, {
    startViewTransition: (update: () => void) => {
      update();
      return { ready: new Promise(() => {}), finished: new Promise<void>((done) => { finish = done; }), skipTransition };
    },
  });
  const user = userEvent.setup();
  render(<ThemeToggle />);
  screen.getByRole('button').focus();
  await user.keyboard('{Enter}');
  expect(document.querySelector('.spill')).toBeInTheDocument();
  await user.keyboard('{Enter}');
  expect(skipTransition).toHaveBeenCalledOnce();
  expect(root).not.toHaveClass('dark');

  await act(async () => finish());
  expect(document.querySelector('.spill')).toBeNull();
  expect(root).not.toHaveClass('theme-vt');
});

test('a press that skips does not also switch back when it lands on the button', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  let finish = () => {};
  Object.assign(document, {
    startViewTransition: (update: () => void) => {
      update();
      return { ready: new Promise(() => {}), finished: new Promise<void>((done) => { finish = done; }), skipTransition: () => finish() };
    },
  });
  render(<ThemeToggle />);
  const button = screen.getByRole('button');
  await act(async () => fireEvent.click(button));
  expect(root).not.toHaveClass('dark');
  await act(async () => fireEvent.pointerDown(button));
  expect(document.querySelector('.spill')).toBeNull();
  await act(async () => fireEvent.click(button));
  expect(root).not.toHaveClass('dark');

  await new Promise((later) => setTimeout(later, 450));
  await act(async () => fireEvent.click(button));
  expect(root).toHaveClass('dark');
  await act(async () => finish());
});

test('a switch takes its animation with it, so it cannot clip the next one', async () => {
  const cancel = vi.fn();
  Object.assign(root, { animate: () => ({ cancel }) });
  let finish = () => {};
  Object.assign(document, {
    startViewTransition: (update: () => void) => {
      update();
      return { ready: Promise.resolve(), finished: new Promise<void>((done) => { finish = done; }), skipTransition: vi.fn() };
    },
  });
  toggleTheme();
  await act(async () => {});
  expect(cancel).not.toHaveBeenCalled();
  await act(async () => finish());
  expect(cancel).toHaveBeenCalledOnce();
  Reflect.deleteProperty(root, 'animate');
});
