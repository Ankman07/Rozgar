import { defineConfig } from 'vitest/config';

// Two projects, so a unit test can never reach a database:
//  - unit:        pure logic and tests with fakes. No database, no setup.
//  - integration: the HTTP contract, through Supertest, against a real MongoDB running in memory.
export default defineConfig({
  test: {
    // Retries would hide flaky tests. A test that passes on the second try is a flaky test: fix it, do not rerun it.
    retry: 0,
    // Test files run one after another. The integration files share one database (rozgar_test) and clear it between
    // tests, so two files running at the same moment would wipe each other's data. (Vitest ignores this option
    // inside a project, so it has to be set here, for every project. The unit tests are fast enough not to mind.)
    fileParallelism: false,
    projects: [
      {
        test: {
          name: 'unit',
          environment: 'node',
          // tests/scripts/ tests the pure parts of the scripts in the repository's scripts/ folder (the smoke test).
          include: ['src/**/*.test.js', 'benchmarks/**/*.test.js', 'tests/scripts/**/*.test.js'],
        },
      },
      {
        test: {
          name: 'integration',
          environment: 'node',
          // tests/redis/ holds the tests that need a real Redis: they skip themselves unless TEST_REDIS_URL is set
          // (to a localhost address). They also use the in-memory MongoDB, so they run in this project.
          include: ['tests/api/**/*.test.js', 'tests/redis/**/*.test.js'],
          globalSetup: ['./tests/setup/globalSetup.js'],
          setupFiles: ['./tests/setup/perFile.js'],
          // The first run downloads the mongod binary; later runs start in a few seconds.
          hookTimeout: 120_000,
          testTimeout: 30_000,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      // The application code. Tests, benchmarks and the one-off scripts are not what we are measuring.
      include: ['src/**/*.js'],
      exclude: ['src/**/*.test.js', 'src/scripts/**'],
      reporter: ['text-summary', 'text', 'json-summary', 'html'],
      reportsDirectory: './coverage',
      // Deliberately NO thresholds. A number that fails the build teaches people to write tests that hit the number.
    },
  },
});
