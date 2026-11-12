# 020. A separate benchmark database and guarded scripts
Status: accepted
Date: 2026-11-12

## Context
Claims about indexes need evidence at a realistic size, and 100,000 jobs created through the API would take far too long. The project's rules forbid seed scripts and direct inserts unless the owner allows them. For Phase 4 only, the owner allowed three scripts against a local database named `rozgar_bench_dev`.

## Decision
- `seedJobs.js` inserts 200 contractors and 100,000 jobs with `insertMany` from a fixed seed (20.6 s). `createJobIndexes.js` builds the indexes and times each. `explainJobs.js` runs a fixed list of queries and prints the plan, keys and documents examined and the median time.
- Every writing script calls `assertSafeToRun` first (flag set, no `mongodb+srv://`, local host, name ends in `_dev`), then requires the name to be exactly `rozgar_bench_dev`. The seed also refuses unless the jobs and contractors collections are empty. The read-only script calls `assertLocalHost`. All run only when executed directly.
- `autoIndex` is off for the scripts, so the collection is measured with and without indexes.

## Alternatives considered
- **Seed `rozgar_dev`:** mixes benchmark data with real development data.
- **Time the API from the outside:** includes network and driver time and hides what MongoDB did. `explain` shows the plan itself.

## Consequences
- Checked: the seed refused a database not named `rozgar_bench_dev` (another `_dev` name, and a `_test` name), a `mongodb+srv://` URI, a remote host, `localhost.evil.com`, the flag unset or set to `1`, and a bad `SEED_JOBS`, each before connecting, and no database was created. The non-empty refusal is covered by a unit test only: the seed was run once, as instructed, so I did not run it a second time.
- `explainJobs.js` with `EXPERIMENTS=true` can create temporary `tmp_*` indexes and drop them; in that mode it needs the same checks as the writing scripts. It reuses an existing index with the same keys instead of building a duplicate, and drops only what it created. The language comparison copies 5,000 jobs into two scratch collections (`jobs_lang_english`, `jobs_lang_none`) that remain in the benchmark database.
- The numbers come from one machine (docs/metrics.md has the details), with each query run 5 times and the median shown. They show what each design does here, not what it will do elsewhere.
- The Docker container used here was started earlier with `-p 27017:27017`, which publishes the port on all network interfaces, not only localhost, and MongoDB has no password. The README now shows `-p 127.0.0.1:27017:27017`; the existing container was not recreated.
- The authorization for these scripts ends with Phase 4.
