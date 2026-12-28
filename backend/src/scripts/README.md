# Scripts

Every script that deletes, seeds or overwrites data must:

1. Import `assertSafeToRun` and call it before connecting to the database.
2. Wrap its work in `if (isMainModule(import.meta.url))`, so importing the file does nothing.
3. Never be added to the default `npm start` or `npm run dev` flow.

`assertSafeToRun` refuses unless `ALLOW_DESTRUCTIVE_SCRIPTS=true` is set, and the URI is a plain `mongodb://` URI
on `localhost`, `127.0.0.1` or `::1` whose database name ends with `_dev` or `_test`.

Template (copy it, do not run it from here):

```js
import mongoose from 'mongoose';
import { assertSafeToRun, isMainModule } from '../utils/safety.js';

const run = async () => {
  const uri = process.env.MONGODB_URI;
  assertSafeToRun(uri, { scriptName: 'example-script' }); // before connecting
  await mongoose.connect(uri);
  try {
    // ...the destructive work goes here...
  } finally {
    await mongoose.disconnect();
  }
};

if (isMainModule(import.meta.url)) {
  run().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
```

Run a script by hand, for example:

```
ALLOW_DESTRUCTIVE_SCRIPTS=true node --env-file=.env src/scripts/example-script.js
```

## The Phase 4 benchmark scripts

Three scripts measure job search on a large dataset. They are the only runnable scripts here, and they were authorized for Phase 4 only. They write only to a **local** database named exactly `rozgar_bench_dev`, never to `rozgar_dev`.

| Script | What it does | Writes? |
| --- | --- | --- |
| `seedJobs.js` | Inserts 200 contractors and `SEED_JOBS` jobs (default 100,000) with `insertMany`, in batches of 5,000, from a fixed random seed. Refuses unless the `jobs` and `contractors` collections are empty. Deletes and overwrites nothing. | yes |
| `createJobIndexes.js` | Builds the Job indexes from the model, one at a time, and prints how long each took and how big it is. With `LANGUAGE_TEST=true` it instead runs the text-index language comparison on two scratch collections. | yes |
| `explainJobs.js` | Runs a fixed list of queries and prints the plan, keys and documents examined, and the median time. With `EXPERIMENTS=true` it also creates temporary `tmp_*` indexes, compares them with `hint()`, and drops them, and compares nearby districts with a search by distance on a scratch copy that it removes. Without it, it is read-only. | only in experiments mode |

All three set `MONGOOSE_AUTO_INDEX=false` (read in `src/config/db.js`), so Mongoose does not build the model's indexes behind your back and the collection can be measured with and without them. Production deployments usually disable `autoIndex` and build indexes in a controlled step like this one.

Start a MongoDB that listens on localhost only (Docker publishes the port on this machine), and point the scripts at the benchmark database. In `.env`, or on the command line:

```
docker run -d -p 127.0.0.1:27017:27017 --name rozgar-mongo mongo:7
MONGODB_URI=mongodb://localhost:27017/rozgar_bench_dev
```

Run them in this order, from `backend/` (the first and second need `ALLOW_DESTRUCTIVE_SCRIPTS=true`, which is set for that one command only):

```
ALLOW_DESTRUCTIVE_SCRIPTS=true node --env-file=.env src/scripts/seedJobs.js
node --env-file=.env src/scripts/explainJobs.js                      # baseline: no indexes except _id
ALLOW_DESTRUCTIVE_SCRIPTS=true node --env-file=.env src/scripts/createJobIndexes.js
node --env-file=.env src/scripts/explainJobs.js                      # the same queries with the indexes
```

To measure one new index fairly, "before" must be the database with every other index, not one with none. `SKIP_INDEX` leaves one out, and running the script again adds it. For the district index (Phase L1), after the seed:

```
ALLOW_DESTRUCTIVE_SCRIPTS=true SKIP_INDEX=jobs_status_district_created node --env-file=.env src/scripts/createJobIndexes.js
node --env-file=.env src/scripts/explainJobs.js                      # before
ALLOW_DESTRUCTIVE_SCRIPTS=true node --env-file=.env src/scripts/createJobIndexes.js
ALLOW_DESTRUCTIVE_SCRIPTS=true EXPERIMENTS=true node --env-file=.env src/scripts/explainJobs.js   # after, plus the experiments
node benchmarks/jobsList.js --path "/api/jobs?district=79&nearby=true" --scenarios A,B --no-login-burst
```

The experiments also compare the list of nearby districts with a search by distance (`$geoNear` and `$geoWithin`). For that they copy the jobs into a scratch collection, `jobs_geo_scratch`, and remove it again. They refuse to start if that collection already exists.

Every seeded job has a `districtCode`: 60 in 100 the main district of its city, the rest a district near it. Districts come from a second random stream, so every other field is the same as in the data the Phase 4 and 5 numbers were measured on. `seedJobs.test.js` checks that. A database seeded before Phase L1 has no districts in it, and the seed will not add to it, so use an empty one.

Run `seedJobs.js` once: it refuses to run again, because the collections are no longer empty. The refusals (wrong database name, `mongodb+srv://`, a remote host, the flag unset, a non-empty collection) all happen before anything is written.

Set `MONGODB_URI` on the command line rather than in `.env` if your `.env` points at `rozgar_dev`: `node --env-file` does not override a variable that is already set in the environment.

## Redis

Scripts and tests may only connect to a Redis on `localhost`, `127.0.0.1` or `::1` (`assertLocalRedisUrl` in `src/utils/safety.js` enforces it, and `backend/benchmarks/jobsList.js` calls it). They never run `FLUSHALL`, `FLUSHDB`, `KEYS *` or `DEBUG`: the cache is invalidated by changing a version number, and `SCAN` is how you look at keys. Every key starts with `rozgar:`, and nothing may require Redis to be present. The full rules are in the "Redis" section of `AGENTS.md` and `CLAUDE.md`. See `backend/README.md` for the local Redis command.
