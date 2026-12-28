import { expect, test } from 'vitest';
import list from '../data/names.json';
import { sounds, whoIs } from './names';

test('names people actually type', () => {
  for (const n of ['Nadia', 'Nusrat', 'fatima', 'Sumaiya Akter', 'TASNIM JAHAN', 'Mst. Rahima Begum', 'Priya', 'Chloé', 'Emily', 'Ayesha Siddiqua', 'নুসরাত', 'ফাতেমা']) expect([n, whoIs(n, list)]).toEqual([n, 'girl']);
  for (const n of ['Rakib', 'Md. Tanvir Hasan', 'Mehedi', 'arif', 'Shakib Al Hasan', 'Rahul', 'André', 'Michael', 'Abdullah', 'Ehsanul Haque Siam', 'সাকিব', 'তানভীর']) expect([n, whoIs(n, list)]).toEqual([n, 'boy']);
});

test('a name it does not know, or no name at all, is left to the questions', () => {
  for (const n of ['Xqzv', '', '   ', '123', 'x']) expect(whoIs(n, list)).toBeNull();
});

test('spellings of the same name count as one', () => {
  for (const same of [['Sumaiya', 'Sumaiyah', 'Sumayya'], ['Tanvir', 'Tanveer', 'Tanbhir'], ['Shakib', 'Sakib', 'Shaqib'], ['Farzana', 'Farjana']]) expect(new Set(same.flatMap(sounds)).size).toBe(1);
});

test('every word votes, and a tie goes to the first', () => {
  const small = { girl: 'nipa ara', boy: 'samim' };
  expect(whoIs('Shamim Ara Nipa', small)).toBe('girl');
  expect(whoIs('Shamim Nipa', small)).toBe('boy');
  expect(whoIs('Nip', small)).toBeNull();
});
