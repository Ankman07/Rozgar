import { test } from 'vitest';
import assert from 'node:assert/strict';
import { jobSearchSchema, ownerJobsSchema } from './querySchemas.js';

// zod leaves keys whose value is undefined; a JSON round trip drops them so objects compare cleanly.
const parse = (query, schema = jobSearchSchema) => {
  const result = schema.safeParse(query);
  return result.success ? { ...result, data: JSON.parse(JSON.stringify(result.data)) } : result;
};
const fieldsWithErrors = (query, schema) => parse(query, schema).error?.issues.map((issue) => issue.path.join('.')).sort();

test('no parameters: page 1, limit 20, nothing else', () => {
  assert.deepEqual(parse({}).data, { page: 1, limit: 20 });
});

test('numbers arrive as text and are converted', () => {
  const { data } = parse({ page: '3', limit: '10', minPay: '600', maxPay: '900', period: 'day' });
  assert.deepEqual(data, { page: 3, limit: 10, minPay: 600, maxPay: 900, period: 'day' });
});

test('empty values count as not provided, and an empty page or limit takes the default', () => {
  const { data } = parse({ q: '', location: '', minPay: '', page: '', limit: '' });
  assert.deepEqual(data, { page: 1, limit: 20 });
});

test('limit above 50, limit 0, page 0 and a negative page are 400s', () => {
  assert.deepEqual(fieldsWithErrors({ limit: '1000' }), ['limit']);
  assert.deepEqual(fieldsWithErrors({ limit: '0' }), ['limit']);
  assert.deepEqual(fieldsWithErrors({ page: '0' }), ['page']);
  assert.deepEqual(fieldsWithErrors({ page: '-2' }), ['page']);
});

test('rubbish numbers are 400s', () => {
  assert.deepEqual(fieldsWithErrors({ page: 'abc' }), ['page']);
  assert.deepEqual(fieldsWithErrors({ page: '1.5' }), ['page']);
  assert.deepEqual(fieldsWithErrors({ minPay: 'lots', period: 'day' }), ['minPay']);
  assert.deepEqual(fieldsWithErrors({ minPay: '-5', period: 'day' }), ['minPay']);
});

test('q: up to 100 characters, trimmed; longer is a 400', () => {
  assert.equal(parse({ q: '  welder  ' }).data.q, 'welder');
  assert.equal(parse({ q: 'a'.repeat(100) }).success, true);
  assert.deepEqual(fieldsWithErrors({ q: 'a'.repeat(101) }), ['q']);
});

test('sort: only the listed values are allowed', () => {
  assert.equal(parse({ sort: 'newest' }).success, true);
  assert.deepEqual(fieldsWithErrors({ sort: 'cheapest' }), ['sort']);
});

test('sort=relevance needs a keyword and sort=payHigh needs a period', () => {
  assert.deepEqual(fieldsWithErrors({ sort: 'relevance' }), ['sort']);
  assert.equal(parse({ sort: 'relevance', q: 'welder' }).success, true);
  assert.deepEqual(fieldsWithErrors({ sort: 'payHigh' }), ['sort']);
  assert.equal(parse({ sort: 'payHigh', period: 'day' }).success, true);
});

test('minPay and maxPay need a period, and maxPay cannot be below minPay', () => {
  assert.deepEqual(fieldsWithErrors({ minPay: '600' }), ['minPay']);
  assert.deepEqual(fieldsWithErrors({ maxPay: '900' }), ['maxPay']);
  assert.deepEqual(fieldsWithErrors({ minPay: '900', maxPay: '600', period: 'day' }), ['maxPay']);
  assert.equal(parse({ minPay: '600', maxPay: '600', period: 'month' }).success, true);
});

test('period: only day or month', () => {
  assert.deepEqual(fieldsWithErrors({ period: 'year' }), ['period']);
});

test('district arrives as text and becomes a number; nearby becomes true or false', () => {
  assert.deepEqual(parse({ district: '490', nearby: 'true' }).data, { page: 1, limit: 20, district: 490, nearby: true });
  assert.equal(parse({ district: '490', nearby: 'false' }).data.nearby, false);
  assert.deepEqual(parse({ district: '', nearby: '' }).data, { page: 1, limit: 20 });
});

test('district: a code that does not exist, a decimal, text or a repeated parameter is a 400', () => {
  for (const district of ['999999', '490.5', 'pune', '0', ['490', '79']]) {
    assert.deepEqual(fieldsWithErrors({ district }), ['district'], JSON.stringify(district));
  }
  assert.deepEqual(fieldsWithErrors({ district: '490', nearby: 'yes' }), ['nearby']);
});

test('nearby needs a district, and says so in words a person can act on', () => {
  const result = parse({ nearby: 'true' });
  assert.deepEqual(result.error.issues.map((issue) => [issue.path.join('.'), issue.message]), [['nearby', 'Choose a district first, then include the districts near it']]);
  assert.deepEqual(fieldsWithErrors({ nearby: 'true' }, ownerJobsSchema), ['nearby']);
  assert.equal(parse({ nearby: 'false' }).success, true); // the same as not asking for it
});

test('skill: one value or a list becomes a list, with at most 5', () => {
  assert.deepEqual(parse({ skill: 'welding' }).data.skill, ['welding']);
  assert.deepEqual(parse({ skill: ['welding', 'masonry'] }).data.skill, ['welding', 'masonry']);
  assert.deepEqual(fieldsWithErrors({ skill: ['a', 'b', 'c', 'd', 'e', 'f'] }), ['skill']);
  assert.deepEqual(fieldsWithErrors({ skill: 'a'.repeat(41) }), ['skill.0']); // the error names the item
});

test('skill: a text like ".*" is accepted as plain text, not as a pattern', () => {
  assert.deepEqual(parse({ skill: '.*' }).data.skill, ['.*']);
});

test('unknown parameters are dropped, including status on the public list', () => {
  assert.deepEqual(parse({ status: 'all', hacker: '1' }).data, { page: 1, limit: 20 });
});

test('the owner schema also accepts status open, closed or all', () => {
  for (const status of ['open', 'closed', 'all']) {
    assert.equal(parse({ status }, ownerJobsSchema).data.status, status);
  }
  assert.deepEqual(fieldsWithErrors({ status: 'banana' }, ownerJobsSchema), ['status']);
});

test('the owner schema keeps the same cross-checks', () => {
  assert.deepEqual(fieldsWithErrors({ sort: 'relevance' }, ownerJobsSchema), ['sort']);
});
