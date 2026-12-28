import { expect, test } from 'vitest';
import { fromAnswers, fromName, guess, type Signals } from './guess';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36';
const LINUX = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36';
const at = (s: Partial<Signals>, proof = fromAnswers('girl')) => guess(proof, { ua: ANDROID, from: '', hour: 14, light: false, day: null, ...s });
const texts = (s: Partial<Signals>) => at(s).clues.map((c) => c.text);

test('the name or the answers always win over the jokes', () => {
  const mostBoyish = { ua: LINUX, from: 'https://news.ycombinator.com/', hour: 3 };
  const mostGirlish = { ua: IPHONE, from: 'https://pinterest.com/', light: true, day: '2026-02-14' };
  expect(at(mostBoyish, fromName('Nadia', 'girl')).who).toBe('girl');
  expect(at(mostGirlish, fromName('Siam', 'boy')).who).toBe('boy');
  expect(at(mostBoyish, fromAnswers('girl')).clues[0]).toEqual({ text: 'Answers like a girl', weight: 200 });
});

test('an Android phone is not mistaken for desktop Linux', () => {
  expect(texts({})).toContain('Chrome on Android');
  expect(texts({}).join()).not.toMatch(/Linux/);
  expect(texts({ ua: ANDROID.replace('Pixel 10)', 'Pixel 10; wv)') })).toContain('On Android');
  expect(texts({ ua: 'Mozilla/5.0 (Android 16; Mobile; rv:150.0) Gecko/150.0 Firefox/150.0' })).toContain('Firefox. Has opinions');
});

test('an app’s own browser counts as coming from that app', () => {
  expect(texts({ ua: `${IPHONE} Instagram 400.0.0` })).toContain('Came from Instagram');
  expect(texts({ from: 'ig' })).toContain('Came from Instagram');
});

test('it is never fully sure, and an unknown browser still gets a guess', () => {
  for (const g of [at({ ua: '' }), at({}), at({ ua: LINUX, hour: 0 }, fromAnswers('boy'))]) {
    expect(g.sure).toBeGreaterThan(50);
    expect(g.sure).toBeLessThan(100);
  }
});
