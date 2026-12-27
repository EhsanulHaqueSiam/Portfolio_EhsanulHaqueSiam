import { expect, test } from 'vitest';
import { offer, todayIso } from './askOut';

const today = '2026-12-28'; // a Monday

test('an old day says how late she is and offers the next free day with the same weekday', () => {
  expect(offer('2026-08-13', today)).toEqual({ line: 'Thu, Aug 13 is gone. You’re 137 days late.', next: '2026-12-31' });
  expect(offer('2026-12-27', today)).toEqual({ line: 'Sun, Dec 27 is gone. You just missed me.', next: '2027-01-03' });
  expect(offer('2026-12-21', today).next).toBe('2027-01-04'); // same weekday as today: next week, not today
  expect(offer('2026-01-05', today).line).toMatch(/357 days ago/);
});

test('Valentine’s Day offers the next Valentine’s Day', () => {
  expect(offer('2026-02-14', today)).toEqual({ line: 'Valentine’s Day. You’re 317 days late. Or 48 days early.', next: '2027-02-14' });
  expect(offer('2026-02-14', '2027-01-10').next).toBe('2027-02-14');
});

test('today is on time, and no day at all offers the next Friday', () => {
  expect(offer(today, today).next).toBe(today);
  expect(offer(null, today).next).toBe('2027-01-01');
  expect(offer(null, '2027-01-01').next).toBe('2027-01-08');
});

test('today is the visitor’s own date', () => {
  expect(todayIso(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
});
