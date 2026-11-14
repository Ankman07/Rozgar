import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jobSearchSchema } from '../src/validation/querySchemas.js';
import { jobsListKey } from '../src/cache/keys.js';
import { hitRatio, makePicker, makeRandom, median, medianOfRuns, percentile, SHAPES, shapeWeights } from './lib.js';

test('there are 40 query shapes and they are all different', () => {
  assert.equal(SHAPES.length, 40);
  assert.equal(new Set(SHAPES).size, 40);
});

test('every shape is a valid search that the API accepts', () => {
  for (const shape of SHAPES) {
    const query = Object.fromEntries(new URL(shape, 'http://localhost').searchParams.entries());
    const params = new URL(shape, 'http://localhost').searchParams;
    const input = { ...query, skill: params.getAll('skill').length > 0 ? params.getAll('skill') : undefined };
    const result = jobSearchSchema.safeParse(input);
    assert.equal(result.success, true, `${shape}: ${result.error?.issues.map((i) => i.message).join(', ')}`);
  }
});

test('the 40 shapes are 40 different cache entries', () => {
  const keys = new Set(
    SHAPES.map((shape) => {
      const params = new URL(shape, 'http://localhost').searchParams;
      const input = Object.fromEntries(params.entries());
      if (params.getAll('skill').length > 0) input.skill = params.getAll('skill');
      return jobsListKey(jobSearchSchema.parse(input), 1);
    })
  );
  assert.equal(keys.size, 40);
});

test('the weights add up to 1 and fall steadily: a few popular shapes, a long tail', () => {
  const weights = shapeWeights();
  assert.ok(Math.abs(weights.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  for (let i = 1; i < weights.length; i += 1) assert.ok(weights[i] < weights[i - 1]);
  const top5 = weights.slice(0, 5).reduce((a, b) => a + b, 0);
  const bottom20 = weights.slice(20).reduce((a, b) => a + b, 0);
  assert.ok(top5 > 0.45 && top5 < 0.6, `top 5 share ${top5}`);
  assert.ok(bottom20 < 0.2, `bottom 20 share ${bottom20}`);
});

test('the picker follows the weights, and the same seed gives the same sequence', () => {
  const draw = (seed, n) => {
    const pick = makePicker(seed);
    return Array.from({ length: n }, pick);
  };
  assert.deepEqual(draw(7, 200), draw(7, 200));
  assert.notDeepEqual(draw(7, 200), draw(8, 200));

  const counts = new Map();
  for (const shape of draw(1, 40_000)) counts.set(shape, (counts.get(shape) ?? 0) + 1);
  const expectedTop = shapeWeights()[0] * 40_000;
  assert.ok(Math.abs(counts.get(SHAPES[0]) - expectedTop) < expectedTop * 0.06, `top shape drawn ${counts.get(SHAPES[0])} times, expected about ${expectedTop}`);
  assert.equal(counts.size, 40, 'every shape should be drawn at least once in 40,000 draws');
  assert.ok(counts.get(SHAPES[0]) > counts.get(SHAPES[39]) * 20);
});

test('the random generator is repeatable and stays in [0, 1)', () => {
  const a = makeRandom(5);
  const b = makeRandom(5);
  for (let i = 0; i < 1000; i += 1) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});

test('percentiles use the nearest rank', () => {
  const hundred = Array.from({ length: 100 }, (_, i) => i + 1); // 1..100
  assert.equal(percentile(hundred, 50), 50);
  assert.equal(percentile(hundred, 95), 95);
  assert.equal(percentile(hundred, 99), 99);
  assert.equal(percentile(hundred, 100), 100);
  assert.equal(percentile([5], 99), 5);
  assert.equal(percentile([], 50), null);
  assert.equal(percentile([3, 1, 2], 50), 2); // unsorted input is fine
});

test('a slow tail shows in p99 even when the average looks fine', () => {
  const times = [...Array.from({ length: 98 }, () => 10), 500, 900];
  const average = times.reduce((a, b) => a + b, 0) / times.length;
  assert.ok(average < 25);
  assert.equal(percentile(times, 50), 10);
  assert.equal(percentile(times, 99), 500);
});

test('median handles odd, even and empty lists', () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
});

test('medianOfRuns takes the median of each numeric field and ignores the others', () => {
  const result = medianOfRuns([
    { rps: 100, p50: 5, label: 'a' },
    { rps: 300, p50: 7, label: 'b' },
    { rps: 200, p50: 6, label: 'c' },
  ]);
  assert.deepEqual(result, { rps: 200, p50: 6 });
});

test('hit ratio leaves out requests that had no cache', () => {
  assert.equal(hitRatio({ hit: 90, miss: 10, bypass: 500 }), 0.9);
  assert.equal(hitRatio({ hit: 0, miss: 0, bypass: 50 }), null);
  assert.equal(hitRatio({}), null);
});
