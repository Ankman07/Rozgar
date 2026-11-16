import { defineConfig } from 'vitest/config';

// One runner for every backend test. Plain unit tests need nothing; the integration tests (added in the next
// commit) get an in-memory MongoDB through their own project, so a unit test can never reach a database.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.js', 'benchmarks/**/*.test.js'],
    // No retries, ever: a test that passes on the second try is a flaky test, and it should fail loudly.
    retry: 0,
  },
});
