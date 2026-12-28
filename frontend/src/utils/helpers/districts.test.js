import { describe, expect, it } from 'vitest';
import file from '../../data/districts.json';
import { indexDistricts, placeName } from './districts';

const index = indexDistricts(file);

describe('indexDistricts', () => {
  it('finds a district by its code, with the name of its state', () => {
    expect(index.byCode.get(490)).toMatchObject({ name: 'Pune', stateName: 'Maharashtra' });
  });

  it('lists every district under exactly one state, in alphabetical order', () => {
    const lists = index.states.map((state) => index.byState.get(state.value));
    expect(lists.flat()).toHaveLength(file.districts.length);
    expect(lists.every((list) => list.length > 0)).toBe(true);
    for (const list of lists) {
      const names = list.map((option) => option.label);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    }
  });
});

describe('placeName', () => {
  it.each([
    ['an area and a district', 490, 'Hinjewadi', 'Hinjewadi, Pune, Maharashtra'],
    ['no area', 490, undefined, 'Pune, Maharashtra'],
    ['an empty area', 490, '  ', 'Pune, Maharashtra'],
    ['an area that repeats the district', 490, ' pune ', 'Pune, Maharashtra'],
    ['only the old text', undefined, 'Pune station', 'Pune station'],
    ['a code that is not in the list', 999999, 'Pune station', 'Pune station'],
    ['nothing at all', undefined, undefined, ''],
  ])('%s', (label, code, area, expected) => {
    expect(placeName(index, code, area)).toBe(expected);
  });

  it('shows just the area while the list is not loaded', () => {
    expect(placeName(null, 490, 'Hinjewadi')).toBe('Hinjewadi');
    expect(placeName(null, 490)).toBe('');
  });
});
