import { test } from 'vitest';
import assert from 'node:assert/strict';
import { buildJobQuery, MAX_QUERY_LENGTH } from './jobQuery.js';
import { DEFAULT_LIMIT, MAX_LIMIT, pageEnvelope, parsePagination } from './paginate.js';

const NEWEST = { createdAt: -1, _id: -1 };

// True if a RegExp appears anywhere inside a value: used to prove no pattern is ever built.
const containsRegExp = (value) => {
  if (value instanceof RegExp) return true;
  if (value && typeof value === 'object') return Object.values(value).some(containsRegExp);
  return false;
};

test('no parameters: open jobs, newest first, with _id as the tiebreaker', () => {
  const { filter, sort, projection } = buildJobQuery({});
  assert.deepEqual(filter, { status: 'open' });
  assert.deepEqual(sort, NEWEST);
  assert.deepEqual(projection, {});
});

test('q: becomes a $text search, trimmed, and the default sort turns to relevance', () => {
  const { filter, sort, projection } = buildJobQuery({ q: '  welder  ' });
  assert.deepEqual(filter.$text, { $search: 'welder' });
  assert.deepEqual(sort, { score: { $meta: 'textScore' }, createdAt: -1, _id: -1 });
  assert.deepEqual(projection, { score: { $meta: 'textScore' } });
});

test('q: is cut to 100 characters', () => {
  const { filter } = buildJobQuery({ q: 'a'.repeat(300) });
  assert.equal(filter.$text.$search.length, MAX_QUERY_LENGTH);
});

test('q: an empty or blank keyword is no keyword at all', () => {
  assert.equal(buildJobQuery({ q: '   ' }).filter.$text, undefined);
  assert.equal(buildJobQuery({ q: 42 }).filter.$text, undefined);
});

test('q: an explicit sort=newest is honoured even with a keyword', () => {
  const { sort, projection } = buildJobQuery({ q: 'welder', sort: 'newest' });
  assert.deepEqual(sort, NEWEST);
  assert.deepEqual(projection, {});
});

test('district: one district is an exact match; with nearby it is the district and its neighbours', () => {
  assert.equal(buildJobQuery({ district: 490 }).filter.districtCode, 490);
  assert.equal(buildJobQuery({ district: 490, nearby: false }).filter.districtCode, 490);
  assert.deepEqual(buildJobQuery({ district: 490, nearby: true }).filter.districtCode, { $in: [490, 491, 466, 494, 497, 496] });
});

test('district: results stay newest first, with or without nearby', () => {
  assert.deepEqual(buildJobQuery({ district: 490 }).sort, NEWEST);
  assert.deepEqual(buildJobQuery({ district: 490, nearby: true }).sort, NEWEST);
});

test('district: anything that is not a district code is ignored, and nearby alone does nothing', () => {
  for (const params of [{ district: '490' }, { district: 999999 }, { district: { $gt: 0 } }, { district: [490] }, { nearby: true }]) {
    assert.equal('districtCode' in buildJobQuery(params).filter, false, JSON.stringify(params));
  }
  assert.equal(buildJobQuery({ district: 490, nearby: 'true' }).filter.districtCode, 490); // only a real true counts
});

test('location: an exact match on the normalized key', () => {
  assert.deepEqual(buildJobQuery({ location: '  New   Delhi ' }).filter.locationKey, 'new delhi');
});

test('skill: one value is an exact match, several mean "has all"', () => {
  assert.equal(buildJobQuery({ skill: 'Welding' }).filter.skills, 'welding');
  assert.deepEqual(buildJobQuery({ skill: ['Welding', ' MASONRY '] }).filter.skills, { $all: ['welding', 'masonry'] });
});

test('skill: duplicates collapse, blanks and non-strings are dropped, at most 5 are used', () => {
  assert.equal(buildJobQuery({ skill: ['welding', 'Welding', ''] }).filter.skills, 'welding');
  assert.equal(buildJobQuery({ skill: [1, null, {}] }).filter.skills, undefined);
  const many = buildJobQuery({ skill: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }).filter.skills.$all;
  assert.deepEqual(many, ['a', 'b', 'c', 'd', 'e']);
});

test('pay: bounds overlap the job range and need a period', () => {
  const { filter } = buildJobQuery({ minPay: 600, maxPay: 900, period: 'day' });
  assert.equal(filter['pay.period'], 'day');
  assert.deepEqual(filter['pay.max'], { $gte: 600 });
  assert.deepEqual(filter['pay.min'], { $lte: 900 });
});

test('pay: bounds without a period are ignored, because day and month amounts cannot be compared', () => {
  const { filter } = buildJobQuery({ minPay: 600, maxPay: 900 });
  assert.equal(filter['pay.max'], undefined);
  assert.equal(filter['pay.min'], undefined);
  assert.equal(filter['pay.period'], undefined);
});

test('pay: a period on its own filters by period, and bad bounds are ignored', () => {
  const { filter } = buildJobQuery({ period: 'month', minPay: -5, maxPay: Number.NaN });
  assert.equal(filter['pay.period'], 'month');
  assert.equal(filter['pay.max'], undefined);
  assert.equal(filter['pay.min'], undefined);
});

test('pay: an unknown period is ignored', () => {
  assert.equal(buildJobQuery({ period: 'year', minPay: 1 }).filter['pay.period'], undefined);
});

test('sort: payHigh sorts by pay.max descending, then newest, then _id', () => {
  const { sort } = buildJobQuery({ sort: 'payHigh', period: 'day' });
  assert.deepEqual(sort, { 'pay.max': -1, createdAt: -1, _id: -1 });
});

test('sort: payHigh without a period and relevance without a keyword fall back to newest', () => {
  assert.deepEqual(buildJobQuery({ sort: 'payHigh' }).sort, NEWEST);
  assert.deepEqual(buildJobQuery({ sort: 'relevance' }).sort, NEWEST);
  assert.deepEqual(buildJobQuery({ sort: 'relevance' }).projection, {});
});

test('sort: an unknown sort falls back to newest', () => {
  assert.deepEqual(buildJobQuery({ sort: 'cheapest' }).sort, NEWEST);
});

test('every sort ends with _id', () => {
  for (const params of [{}, { q: 'x' }, { sort: 'payHigh', period: 'day' }, { q: 'x', sort: 'newest' }]) {
    const keys = Object.keys(buildJobQuery(params).sort);
    assert.equal(keys.at(-1), '_id');
  }
});

test('status: the public always gets open jobs, whatever it asks for', () => {
  for (const status of ['open', 'closed', 'all', 'banana', undefined]) {
    assert.equal(buildJobQuery({ status }, { isOwner: false }).filter.status, 'open');
  }
});

test('status: the owner can ask for closed or all, and defaults to open', () => {
  assert.equal(buildJobQuery({ status: 'closed' }, { isOwner: true }).filter.status, 'closed');
  assert.equal('status' in buildJobQuery({ status: 'all' }, { isOwner: true }).filter, false);
  assert.equal(buildJobQuery({}, { isOwner: true }).filter.status, 'open');
  assert.equal(buildJobQuery({ status: 'banana' }, { isOwner: true }).filter.status, 'open');
});

test('all the parameters together', () => {
  const { filter, sort } = buildJobQuery({
    q: 'welder',
    location: 'Pune',
    skill: ['welding', 'steel'],
    minPay: 600,
    period: 'day',
    sort: 'relevance',
  });
  assert.deepEqual(filter, {
    status: 'open',
    $text: { $search: 'welder' },
    locationKey: 'pune',
    skills: { $all: ['welding', 'steel'] },
    'pay.period': 'day',
    'pay.max': { $gte: 600 },
  });
  assert.deepEqual(sort, { score: { $meta: 'textScore' }, createdAt: -1, _id: -1 });
});

test('a regular expression typed by a user is plain text, and no RegExp is ever built', () => {
  const hostile = {
    q: '.*',
    location: '.*',
    skill: ['.*', '(a+)+$', '^admin'],
    minPay: 1,
    maxPay: 2,
    period: 'day',
  };
  const { filter } = buildJobQuery(hostile);
  assert.equal(containsRegExp(filter), false);
  assert.equal(filter.locationKey, '.*'); // compared as the literal text ".*", which matches nothing real
  assert.deepEqual(filter.skills, { $all: ['.*', '(a+)+$', '^admin'] });
  assert.deepEqual(filter.$text, { $search: '.*' });
});

test('an operator object in place of a string is ignored', () => {
  const { filter } = buildJobQuery({ location: { $ne: '' }, q: { $gt: '' }, skill: { $ne: 'x' } });
  assert.deepEqual(filter, { status: 'open' });
});

test('pagination: defaults', () => {
  assert.deepEqual(parsePagination({}), { page: 1, limit: DEFAULT_LIMIT, skip: 0 });
  assert.deepEqual(parsePagination(), { page: 1, limit: DEFAULT_LIMIT, skip: 0 });
});

test('pagination: skip is (page - 1) * limit', () => {
  assert.deepEqual(parsePagination({ page: '3', limit: '10' }), { page: 3, limit: 10, skip: 20 });
  assert.deepEqual(parsePagination({ page: 2000, limit: 50 }), { page: 2000, limit: 50, skip: 99_950 });
});

test('pagination: limit above the maximum is cut down, below 1 is raised', () => {
  assert.equal(parsePagination({ limit: 1000 }).limit, MAX_LIMIT);
  assert.equal(parsePagination({ limit: 0 }).limit, 1);
  assert.equal(parsePagination({ limit: -5 }).limit, 1);
});

test('pagination: page 0, a negative page and rubbish become page 1', () => {
  for (const page of [0, -3, 'abc', '', null, undefined, {}, Number.NaN]) {
    assert.equal(parsePagination({ page }).page, 1, `page ${JSON.stringify(page)}`);
  }
});

test('pagination: a non-numeric limit becomes the default', () => {
  for (const limit of ['abc', '', null, {}, []]) {
    assert.equal(parsePagination({ limit }).limit, DEFAULT_LIMIT);
  }
});

test('the envelope has data, page, limit, total and totalPages', () => {
  assert.deepEqual(pageEnvelope(['a'], 101, { page: 2, limit: 50 }), { data: ['a'], page: 2, limit: 50, total: 101, totalPages: 3 });
  assert.deepEqual(pageEnvelope([], 0, { page: 1, limit: 20 }), { data: [], page: 1, limit: 20, total: 0, totalPages: 0 });
});
