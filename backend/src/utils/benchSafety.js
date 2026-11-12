import { assertSafeToRun } from './safety.js';

// Extra rules for the Phase 4 benchmark scripts, kept apart from the scripts so they can be unit-tested.
// They are checked IN ADDITION to assertSafeToRun (src/utils/safety.js), never instead of it.

export const BENCH_DATABASE = 'rozgar_bench_dev';

const refuser = (scriptName) => (reason) => {
  throw new Error(`Refusing to run ${scriptName}: ${reason}`);
};

// The name of the database in a MongoDB URI, or '' if there is none or the URI cannot be parsed.
export const databaseName = (mongoUri) => {
  try {
    return decodeURIComponent(new URL(mongoUri).pathname.replace(/^\//, ''));
  } catch {
    return '';
  }
};

// The benchmark writes only to a database named exactly rozgar_bench_dev, never to your real development data.
export const assertBenchDatabase = (mongoUri, { scriptName = 'unknown script' } = {}) => {
  const name = databaseName(mongoUri);
  if (name !== BENCH_DATABASE) {
    refuser(scriptName)(`the database must be named exactly ${BENCH_DATABASE} (this one is "${name || 'none'}").`);
  }
};

// The seed script never overwrites or adds to existing data: every collection it writes to must be empty.
export const assertEmpty = (collectionName, count, { scriptName = 'unknown script' } = {}) => {
  if (count !== 0) {
    refuser(scriptName)(`the ${collectionName} collection already holds ${count} documents. Nothing was changed.`);
  }
};

// Everything the seed script checks before it touches the database, in the order it checks it. The first
// four need only the URI and the environment; the last needs the document counts, which the script reads
// after connecting. If any check fails nothing has been changed.
export const assertSeedAllowed = (mongoUri, { existingJobs = 0, existingContractors = 0, scriptName = 'seedJobs' } = {}) => {
  assertSafeToRun(mongoUri, { scriptName }); // flag set, not srv, local host, name ends in _dev or _test
  assertBenchDatabase(mongoUri, { scriptName }); // and the name is exactly rozgar_bench_dev
  assertEmpty('jobs', existingJobs, { scriptName });
  assertEmpty('contractors', existingContractors, { scriptName });
};

// SEED_JOBS from the environment: a whole number from 1 to 1,000,000, default 100,000.
export const parseSeedCount = (value, { scriptName = 'unknown script' } = {}) => {
  if (value === undefined || value === '') return 100_000;
  const count = Number(value);
  if (!Number.isInteger(count) || count < 1 || count > 1_000_000) {
    refuser(scriptName)(`SEED_JOBS must be a whole number from 1 to 1000000 (got "${value}").`);
  }
  return count;
};
