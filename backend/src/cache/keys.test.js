import { test } from 'vitest';
import assert from 'node:assert/strict';
import { canonicalJobParams, jobsListKey, stableStringify } from './keys.js';

const key = (params, version = 1) => jobsListKey(params, version);

test('the key has the documented shape', () => {
  assert.match(key({}, 7), /^rozgar:jobs:list:v7:[0-9a-f]{40}$/);
});

test('page=1&limit=20 and the defaults give the same key', () => {
  assert.equal(key({ page: 1, limit: 20 }), key({}));
  assert.equal(key({ page: 1 }), key({ limit: 20 }));
  assert.equal(key({ page: '1', limit: '20' }), key({}));
});

test('the order of the parameters does not matter', () => {
  const a = { q: 'welder', location: 'Pune', page: 2, limit: 10, period: 'day', minPay: 600 };
  const b = { minPay: 600, period: 'day', limit: 10, page: 2, location: 'Pune', q: 'welder' };
  assert.equal(key(a), key(b));
});

test('unknown parameters are dropped, so junk cannot make new cache entries', () => {
  const clean = key({ q: 'welder' });
  assert.equal(key({ q: 'welder', junk: '1' }), clean);
  assert.equal(key({ q: 'welder', junk: '2', other: 'x', status: 'all' }), clean);
  assert.equal(key({ q: 'welder', __proto__x: 'y' }), clean);
});

test('different searches give different keys', () => {
  const keys = new Set([
    key({}),
    key({ q: 'welder' }),
    key({ q: 'plumber' }),
    key({ location: 'pune' }),
    key({ location: 'nagpur' }),
    key({ skill: ['welding'] }),
    key({ skill: ['masonry'] }),
    key({ page: 2 }),
    key({ limit: 50 }),
    key({ period: 'day' }),
    key({ period: 'day', minPay: 600 }),
    key({ period: 'day', minPay: 700 }),
    key({ period: 'day', sort: 'payHigh' }),
    key({ q: 'welder', sort: 'newest' }),
  ]);
  assert.equal(keys.size, 14);
});

// The parameter list in canonicalJobParams is written by hand. A parameter the search uses but the key leaves out
// makes two different searches share one entry, and people are shown another place's jobs.
test('a search in another district, or with nearby on instead of off, has another key', () => {
  const keys = new Set([
    key({}),
    key({ district: 490 }),
    key({ district: 212 }),
    key({ district: 490, nearby: true }),
    key({ district: 212, nearby: true }),
  ]);
  assert.equal(keys.size, 5);
});

test('the same district search has one key, whatever the parameter order, and nearby=false is the same as no nearby', () => {
  assert.equal(key({ district: 490, nearby: true, q: 'welder' }), key({ q: 'welder', nearby: true, district: 490 }));
  assert.equal(key({ district: 490, nearby: false }), key({ district: 490 }));
  assert.deepEqual(canonicalJobParams({ nearby: true, district: 490 }), { page: 1, limit: 20, sort: 'newest', district: 490, nearby: true });
});

test('a district the search ignores is ignored by the key too, and nearby alone changes nothing', () => {
  assert.equal(key({ district: 999999 }), key({}));
  assert.equal(key({ district: { $gt: 0 } }), key({}));
  assert.equal(key({ nearby: true }), key({}));
});

test('the version is part of the key, so a new version reaches nothing old', () => {
  assert.notEqual(key({ q: 'x' }, 1), key({ q: 'x' }, 2));
  assert.ok(key({ q: 'x' }, 1).startsWith('rozgar:jobs:list:v1:'));
});

test('text is normalized the way the search normalizes it', () => {
  assert.equal(key({ location: '  PUNE ' }), key({ location: 'pune' }));
  assert.equal(key({ location: 'New   Delhi' }), key({ location: 'new delhi' }));
  assert.equal(key({ q: '  Arc   Welder ' }), key({ q: 'arc welder' }));
  assert.equal(key({ skill: ' Welding ' }), key({ skill: ['welding'] }));
});

test('the order of the skills does not matter, and duplicates collapse', () => {
  assert.equal(key({ skill: ['welding', 'masonry'] }), key({ skill: ['masonry', 'welding'] }));
  assert.equal(key({ skill: ['welding', 'Welding'] }), key({ skill: ['welding'] }));
});

test('the sort that will really be used is what counts', () => {
  assert.equal(key({ sort: 'newest' }), key({}));
  assert.equal(key({ q: 'welder', sort: 'relevance' }), key({ q: 'welder' })); // relevance is the default with a keyword
  assert.equal(key({ sort: 'relevance' }), key({})); // no keyword: falls back to newest
  assert.equal(key({ sort: 'payHigh' }), key({})); // no period: falls back to newest
});

test('pay bounds without a period are ignored, as they are by the search', () => {
  assert.equal(key({ minPay: 600, maxPay: 900 }), key({}));
  assert.notEqual(key({ period: 'day', minPay: 600 }), key({ period: 'day' }));
});

test('bad pay values and an unknown period are ignored', () => {
  assert.equal(key({ period: 'year' }), key({}));
  assert.equal(key({ period: 'day', minPay: -5 }), key({ period: 'day' }));
  assert.equal(key({ period: 'day', minPay: Number.NaN }), key({ period: 'day' }));
});

test('operator objects and non-text values are ignored', () => {
  assert.equal(key({ location: { $ne: '' }, q: { $gt: '' } }), key({}));
});

test('limit and page are clamped the same way as the query', () => {
  assert.equal(key({ limit: 1000 }), key({ limit: 50 }));
  assert.equal(key({ page: 0 }), key({ page: 1 }));
});

test('canonicalJobParams lists only what the search uses, with defaults', () => {
  assert.deepEqual(canonicalJobParams({}), { page: 1, limit: 20, sort: 'newest' });
  assert.deepEqual(canonicalJobParams({ q: 'Welder', skill: 'B', junk: 1 }), {
    page: 1,
    limit: 20,
    sort: 'relevance',
    q: 'welder',
    skill: ['b'],
  });
});

test('stableStringify sorts keys, so the same object always gives the same text', () => {
  assert.equal(stableStringify({ b: 1, a: [2, { d: 1, c: 2 }] }), stableStringify({ a: [2, { c: 2, d: 1 }], b: 1 }));
  assert.equal(stableStringify({ b: 1, a: 2 }), '{"a":2,"b":1}');
});

test('the key contains no user text, only a hash', () => {
  assert.ok(!key({ q: 'secret words here', location: 'private city' }).includes('secret'));
});
