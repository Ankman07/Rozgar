import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { assertBenchDatabase, assertEmpty, assertSeedAllowed, BENCH_DATABASE, databaseName, parseSeedCount } from './benchSafety.js';

const GOOD = `mongodb://localhost:27017/${BENCH_DATABASE}`;

let savedFlag;
beforeEach(() => {
  savedFlag = process.env.ALLOW_DESTRUCTIVE_SCRIPTS;
  process.env.ALLOW_DESTRUCTIVE_SCRIPTS = 'true';
});
afterEach(() => {
  if (savedFlag === undefined) delete process.env.ALLOW_DESTRUCTIVE_SCRIPTS;
  else process.env.ALLOW_DESTRUCTIVE_SCRIPTS = savedFlag;
});

test('databaseName reads the name from a URI, or gives an empty string', () => {
  assert.equal(databaseName(GOOD), BENCH_DATABASE);
  assert.equal(databaseName('mongodb://localhost:27017'), '');
  assert.equal(databaseName('not a uri'), '');
});

test('assertBenchDatabase accepts only rozgar_bench_dev', () => {
  assert.doesNotThrow(() => assertBenchDatabase(GOOD));
  for (const name of ['rozgar_dev', 'rozgar_bench', 'rozgar_bench_dev2', 'x_rozgar_bench_dev', 'rozgar_test']) {
    assert.throws(() => assertBenchDatabase(`mongodb://localhost:27017/${name}`), /rozgar_bench_dev/, name);
  }
});

test('assertEmpty refuses any existing documents and says nothing was changed', () => {
  assert.doesNotThrow(() => assertEmpty('jobs', 0));
  assert.throws(() => assertEmpty('jobs', 1), /already holds 1 documents.*Nothing was changed/);
});

test('seed: everything fine is allowed', () => {
  assert.doesNotThrow(() => assertSeedAllowed(GOOD));
});

test('seed refuses a database not named rozgar_bench_dev (even another _dev one, such as rozgar_dev)', () => {
  assert.throws(() => assertSeedAllowed('mongodb://localhost:27017/rozgar_dev'), /exactly rozgar_bench_dev/);
  assert.throws(() => assertSeedAllowed('mongodb://localhost:27017/rozgar_test'), /exactly rozgar_bench_dev/);
});

test('seed refuses a mongodb+srv:// URI', () => {
  assert.throws(() => assertSeedAllowed(`mongodb+srv://localhost/${BENCH_DATABASE}`), /srv/);
});

test('seed refuses a remote host', () => {
  assert.throws(() => assertSeedAllowed(`mongodb://db.example.com:27017/${BENCH_DATABASE}`), /host/);
  assert.throws(() => assertSeedAllowed(`mongodb://localhost.evil.com/${BENCH_DATABASE}`), /host/);
});

test('seed refuses when ALLOW_DESTRUCTIVE_SCRIPTS is unset', () => {
  delete process.env.ALLOW_DESTRUCTIVE_SCRIPTS;
  assert.throws(() => assertSeedAllowed(GOOD), /ALLOW_DESTRUCTIVE_SCRIPTS/);
});

test('seed refuses a non-empty jobs collection, and a non-empty contractors collection', () => {
  assert.throws(() => assertSeedAllowed(GOOD, { existingJobs: 100000 }), /jobs collection already holds 100000/);
  assert.throws(() => assertSeedAllowed(GOOD, { existingContractors: 3 }), /contractors collection already holds 3/);
});

test('seed checks the URI before the counts, so a bad URI is reported first', () => {
  assert.throws(() => assertSeedAllowed('mongodb://localhost:27017/rozgar_dev', { existingJobs: 5 }), /exactly rozgar_bench_dev/);
});

test('SEED_JOBS defaults to 100000 and must be a whole number from 1 to 1000000', () => {
  assert.equal(parseSeedCount(undefined), 100000);
  assert.equal(parseSeedCount(''), 100000);
  assert.equal(parseSeedCount('5000'), 5000);
  for (const bad of ['0', '-1', '1.5', 'abc', '1000001']) {
    assert.throws(() => parseSeedCount(bad), /SEED_JOBS/, bad);
  }
});
