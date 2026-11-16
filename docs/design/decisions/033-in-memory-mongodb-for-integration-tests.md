# 033. A real MongoDB in memory for the integration tests
Status: accepted
Date: 2026-11-16

## Context
The bugs that matter in this app happen in how the API and the database work together: a unique index that turns a double click into a 409, a text index that ranks a title above a description, `populate` that must not expose a PAN, cascade hooks that remove applications, error code 11000. The integration tests need a database. They must also never touch a development or hosted one.

## Decision
`mongodb-memory-server` starts a real `mongod` (pinned to 7.0.45, a 7.0.x release to match the `mongo:7` development image) once per test run, in memory. Every integration file connects to a database named `rozgar_test` on it, builds every model's indexes before its tests (`Model.init()`), and clears data between tests only through `assertSafeToRun`. The test setup deletes `MONGODB_URI` and `REDIS_URL` from the environment and sets test values, and `npm test` does not load `.env`.

## Alternatives considered
- **Mock Mongoose:** fast, but it would test the mock. A mocked `create` cannot raise a duplicate-key error from a real index, and a mocked `find` cannot rank text search.
- **A shared development database:** realistic and free, but tests would write into data a person cares about, and a wrong connection string could wipe it. Rejected outright.
- **A Docker MongoDB for the tests:** the same engine, but a developer must start it first, and CI needs a service container. The in-memory server needs nothing running.
- **One database per test file, run in parallel:** faster. Not done: the guard requires a name ending in `_test`, the prompt asked for `rozgar_test`, and serial files are simple to reason about.

## Consequences
- The first run downloads the binary (605 MB as a zip on Windows, about 65 MB on disk), once; CI caches it, keyed on a hash of the file that pins the version.
- Startup is slower than a pure unit test (the whole backend suite takes about 90 s here, most of it per-file setup and the registration tests' real bcrypt).
- The tests run against 7.0.45 only. A behavior that differs on another MongoDB version is not seen.
- Integration files run one after another because they share the database. A first run with files in parallel failed (two files wiped each other's data); see [035](035-test-isolation-and-no-flakiness-rules.md).
- A memory server is single-node, so what needs a replica set (transactions) is not tested. The cascade deletes are not transactional either, which the known gaps already say.
