import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { keepSnow, loadSnow, orderSnow, takeSnowOrder, toggleWinter } from './winter';

const root = document.documentElement;
const on = () => root.hasAttribute('data-winter');

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  root.removeAttribute('data-winter');
});

test('turning winter off in December is remembered, and turning it back on leaves nothing behind', () => {
  vi.setSystemTime(new Date(2026, 11, 24));
  root.setAttribute('data-winter', '');
  toggleWinter();
  expect([on(), localStorage.getItem('winter')]).toEqual([false, 'off']);
  toggleWinter();
  expect([on(), localStorage.getItem('winter')]).toEqual([true, null]);
});

test('in July it is the other way round', () => {
  vi.setSystemTime(new Date(2027, 6, 1));
  toggleWinter();
  expect([on(), localStorage.getItem('winter')]).toEqual([true, 'on']);
  toggleWinter();
  expect([on(), localStorage.getItem('winter')]).toEqual([false, null]);
});

test('only a snowman is worth keeping, and a broken save is no snowman', () => {
  const men = [{ x: 0.25, r: [9, 7], on: 0, hat: true }];
  keepSnow({ balls: [], men, snow: [[1, 2]] });
  expect(loadSnow()).toEqual({ balls: [], men });
  keepSnow({ balls: [{ x: 0.5, r: 5, on: 0 }], men: [] });
  expect(loadSnow()).toBeNull();
  localStorage.setItem('snowman', '{oops');
  expect(loadSnow()).toBeNull();
});

test('an order from the menu is taken once', () => {
  orderSnow('build');
  expect(takeSnowOrder()).toBe('build');
  expect(takeSnowOrder()).toBeNull();
});
