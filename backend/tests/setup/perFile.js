import mongoose from 'mongoose';
import { afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import { initCache } from '../../src/cache/index.js';
import { TEST_SECRETS } from '../../src/config/turnstile.js';
import { assertLocalHost } from '../../src/utils/safety.js';

// This file runs before every integration test file, and before that file imports anything from src/.
//
// How the tests are kept away from your real .env and your real databases:
//  - Vitest does not load .env files into process.env, and `npm test` does not pass --env-file (the dev and start
//    scripts do). So nothing from backend/.env is read.
//  - Whatever the shell or CI put in the environment is deleted below, then every value the app reads is set to a
//    test value. A MONGODB_URI or REDIS_URL pointing anywhere is ignored: the app under test is never given a
//    connection string, and these tests connect Mongoose only to the in-memory server below.

for (const name of Object.keys(process.env)) {
  if (name.startsWith('RATE_LIMIT_') || name.startsWith('TURNSTILE_')) delete process.env[name];
}
for (const name of ['MONGODB_URI', 'REDIS_URL', 'TRUST_PROXY', 'CORS_ORIGIN', 'JWT_EXPIRES_IN', 'CACHE_TTL_SECONDS', 'MONGOOSE_AUTO_INDEX']) {
  delete process.env[name];
}

Object.assign(process.env, {
  NODE_ENV: 'test',
  // A fixture for the tests: long enough to pass the 32-character rule, and obviously not a real secret.
  JWT_SECRET: 'TEST-FIXTURE-secret-not-for-real-use-0123456789abcdef',
  // Cloudflare's published always-pass TEST secret. The Turnstile verifier is replaced by a fake in most tests anyway.
  TURNSTILE_SECRET_KEY: TEST_SECRETS.alwaysPass,
  // The guard in utils/safety.js refuses to wipe anything unless this is "true". It is set here, in the test setup only.
  ALLOW_DESTRUCTIVE_SCRIPTS: 'true',
});

const uri = process.env.TEST_MONGO_URI;
if (!uri) throw new Error('TEST_MONGO_URI is not set. The integration tests must run through `vitest run` so the global setup starts the in-memory MongoDB.');
// Belt and braces: the in-memory server listens on 127.0.0.1, so this can only fail if something else set the variable.
assertLocalHost(uri, { scriptName: 'integration test setup' });

// Any test that reaches for the internet is a bug in the test: it would be slow, flaky and fail offline.
// Reinstalled before each test, so a fake installed by one test cannot leak into the next.
beforeEach(() => {
  vi.stubGlobal('fetch', () => {
    throw new Error('A test tried to use the real fetch (the network). Stub it in the test instead.');
  });
});

// The cache is process-wide state (the model hooks reach it too). Put it back to "no cache" after every test so a
// cache one test set up cannot answer the next test's requests.
afterEach(() => {
  initCache();
});

beforeAll(async () => {
  await mongoose.connect(uri);
  // Every model, imported here so its indexes exist before any test runs. Without this, a duplicate-key test can
  // pass or fail depending on whether the unique index finished building first (a classic flaky test).
  await Promise.all(
    ['User', 'Laborer', 'Contractor', 'Job', 'Application'].map(async (name) => {
      const { default: Model } = await import(`../../src/models/${name}.js`);
      await Model.init();
    })
  );
});

afterAll(async () => {
  await mongoose.disconnect();
});
