import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { districtName, isDistrictCode, nearbyCodes } from './districts.js';

const readJson = (relativePath) => JSON.parse(readFileSync(new URL(relativePath, import.meta.url), 'utf8'));
const backend = readJson('../data/districts.json');
const frontend = readJson('../../../frontend/src/data/districts.json');

const PUNE = 490;
const SATARA = 494;
const NAGPUR = 484;
const NEW_DELHI = 79;

test('the data is the snapshot we checked: 774 districts in 36 states and union territories', () => {
  assert.equal(backend.districts.length, 774);
  assert.equal(backend.states.length, 36);
  assert.equal(nearbyCodes(NEW_DELHI).length, 23); // itself and 22 neighbours, the largest group there is
});

test('codes are unique, and every district belongs to a state in the file', () => {
  assert.equal(new Set(backend.districts.map((district) => district.code)).size, backend.districts.length);
  const states = new Set(backend.states.map((state) => state.code));
  assert.equal(states.size, backend.states.length);
  assert.deepEqual(backend.districts.filter((district) => !states.has(district.state)), []);
});

test('names are unique within a state, so a person can tell the options of one list apart', () => {
  const seen = new Set(backend.districts.map((district) => `${district.state}/${district.name.toLowerCase()}`));
  assert.equal(seen.size, backend.districts.length);
});

test('every neighbour exists, no district lists itself or lists a neighbour twice', () => {
  for (const { code, name, nearby } of backend.districts) {
    assert.deepEqual(nearby.filter((other) => !isDistrictCode(other)), [], `${name} lists an unknown code`);
    assert.equal(nearby.includes(code), false, `${name} lists itself`);
    assert.equal(new Set(nearby).size, nearby.length, `${name} lists a neighbour twice`);
  }
});

test('nearby is mutual: if B is near A, A is near B', () => {
  const nearby = new Map(backend.districts.map((district) => [district.code, new Set(district.nearby)]));
  const oneWay = backend.districts.flatMap(({ code, nearby: others }) => others.filter((other) => !nearby.get(other).has(code)).map((other) => [code, other]));
  assert.deepEqual(oneWay, []);
});

// The two files are generated together but live in two apps. This catches someone updating only one of them,
// which would let the form offer a district the API refuses.
test('the frontend file has the same version, states, codes and names as the backend file', () => {
  assert.equal(frontend.version, backend.version);
  assert.deepEqual(frontend.states, backend.states);
  assert.deepEqual(frontend.districts, backend.districts.map(({ code, name, state }) => ({ code, name, state })));
});

test('isDistrictCode accepts only a number that is a district code', () => {
  assert.equal(isDistrictCode(PUNE), true);
  for (const bad of ['490', 490.5, 0, -1, 999999, NaN, null, undefined, {}, { $gt: 0 }, [PUNE]]) {
    assert.equal(isDistrictCode(bad), false, `should reject ${JSON.stringify(bad)}`);
  }
});

test('nearbyCodes: the district first, then its neighbours; nothing for an unknown code', () => {
  assert.deepEqual(nearbyCodes(PUNE), [490, 491, 466, 494, 497, 496]);
  assert.ok(nearbyCodes(PUNE).includes(SATARA));
  assert.ok(!nearbyCodes(PUNE).includes(NAGPUR));
  assert.deepEqual(nearbyCodes(999999), []);
});

test('a caller cannot change the shared data through the list it gets', () => {
  nearbyCodes(PUNE).push(NAGPUR);
  assert.ok(!nearbyCodes(PUNE).includes(NAGPUR));
});

test('districtName gives the display name, and undefined for an unknown code', () => {
  assert.equal(districtName(PUNE), 'Pune');
  assert.equal(districtName(999999), undefined);
});
