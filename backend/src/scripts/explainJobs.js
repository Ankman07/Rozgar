// Read-only: runs a fixed list of job queries against the LOCAL benchmark database and prints what MongoDB did
// for each (explain "executionStats"). Run it directly:
//   node --env-file=.env src/scripts/explainJobs.js
// with MONGODB_URI=mongodb://localhost:27017/rozgar_bench_dev  (see src/scripts/README.md).
// JSON_OUT=path.json also writes the results to a file.
//
// The queries are built with the same buildJobQuery the API uses, so what is measured is what the API runs.
//
// With EXPERIMENTS=true it ALSO creates a few temporary indexes (named tmp_*), runs hinted queries against
// them to compare index designs, and drops them again in a finally block. It also copies the jobs into a scratch
// collection (jobs_geo_scratch) with a map point each, to compare a search by distance with the list of nearby
// districts the API uses, and removes that collection again. Those are the only writes this script can do, so in
// that mode it additionally requires the same safety checks as the other scripts.
import { readFileSync, writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Job from '../models/Job.js';
import { assertBenchDatabase } from '../utils/benchSafety.js';
import { nearbyCodes } from '../utils/districts.js';
import { buildJobQuery } from '../utils/jobQuery.js';
import { parsePagination } from '../utils/paginate.js';
import { assertLocalHost, assertSafeToRun, isMainModule } from '../utils/safety.js';

const SCRIPT = 'explainJobs';
const RUNS = 5;

const median = (numbers) => [...numbers].sort((a, b) => a - b)[Math.floor(numbers.length / 2)];

// The query the API would run for these parameters, as driver find() arguments.
const apiQuery = (params) => {
  const { filter, sort, projection } = buildJobQuery(params);
  const { skip, limit } = parsePagination(params);
  return { filter, sort, projection, skip, limit };
};

const cursorFor = ({ filter, sort, projection, skip, limit }, hint) => {
  const cursor = Job.collection.find(filter, { projection }).sort(sort).skip(skip).limit(limit);
  return hint ? cursor.hint(hint) : cursor;
};

// The stages of the winning plan from the top down, e.g. ["LIMIT", "FETCH", "IXSCAN"], and the indexes used.
const walkPlan = (plan) => {
  const stages = [];
  const indexes = [];
  const visit = (node) => {
    if (!node) return;
    if (node.stage) stages.push(node.stage);
    if (node.indexName) indexes.push(node.indexName);
    visit(node.queryPlan);
    visit(node.inputStage);
    (node.inputStages ?? []).forEach(visit);
  };
  visit(plan);
  return { stages, indexes };
};

// Stages from the top down as text. A search over several districts can have one IXSCAN for each of them, so a stage
// that repeats is written once with a count: "SORT_MERGE > IXSCAN x23".
const describePlan = (stages) => {
  const groups = [];
  for (const stage of stages) {
    const last = groups.at(-1);
    if (last?.stage === stage) last.count += 1;
    else groups.push({ stage, count: 1 });
  }
  return groups.map(({ stage, count }) => (count > 1 ? `${stage} x${count}` : stage)).join(' > ');
};

// What a query did, from its explain output. An aggregation that MongoDB cannot run entirely inside the query engine
// is explained as a list: the part that reads the collection first, then the later stages with their names.
const readExplain = (explain) => {
  if (!explain.stages) return { ...walkPlan(explain.queryPlanner.winningPlan), stats: explain.executionStats, nReturned: explain.executionStats.nReturned };
  const [reader, ...later] = explain.stages;
  const read = Object.values(reader).find((value) => value?.queryPlanner);
  const { stages, indexes } = walkPlan(read.queryPlanner.winningPlan);
  const laterNames = later.map((stage) => Object.keys(stage).find((key) => key.startsWith('$')));
  return { stages: [...laterNames.reverse(), ...stages], indexes, stats: read.executionStats, nReturned: Number(later.at(-1)?.nReturned ?? read.executionStats.nReturned) };
};

// Runs what `makeCursor` returns RUNS times, once explained and once for real each time.
const measureCursor = async (name, makeCursor) => {
  const explains = [];
  const clientMs = [];
  for (let run = 0; run < RUNS; run += 1) {
    explains.push(readExplain(await makeCursor().explain('executionStats')));
    const started = performance.now();
    await makeCursor().toArray();
    clientMs.push(performance.now() - started);
  }

  const { stages, indexes, stats, nReturned } = explains[0];
  return {
    name,
    plan: describePlan(stages),
    indexes: [...new Set(indexes)].join(', ') || '-',
    nReturned,
    keysExamined: stats.totalKeysExamined,
    docsExamined: stats.totalDocsExamined,
    inMemorySort: stages.includes('SORT') || stages.includes('$sort'),
    serverMsMedian: median(explains.map((explain) => explain.stats.executionTimeMillis)),
    clientMsMedian: Number(median(clientMs).toFixed(1)),
  };
};

const measure = (name, query, { hint } = {}) => measureCursor(name, () => cursorFor(query, hint));

const countTimings = async (name, filter) => {
  const times = [];
  let total = 0;
  for (let run = 0; run < RUNS; run += 1) {
    const started = performance.now();
    total = await Job.collection.countDocuments(filter);
    times.push(performance.now() - started);
  }
  return { name, total, clientMsMedian: Number(median(times).toFixed(1)) };
};

const countRow = (result) =>
  result.error ? `| ${result.name} | MongoDB refused: ${result.error} | - |` : `| ${result.name} | ${result.total} | ${result.clientMsMedian} |`;

// A query MongoDB refuses (for example $text without a text index) is a result too, not a reason to stop.
const attempt = async (name, run) => {
  try {
    return await run();
  } catch (err) {
    return { name, error: err.message };
  }
};

const row = (result) =>
  result.error
    ? `| ${result.name} | MongoDB refused: ${result.error} | - | - | - | - | - | - | - |`
    : `| ${result.name} | ${result.plan} | ${result.indexes} | ${result.nReturned} | ${result.keysExamined} | ${result.docsExamined} | ${result.inMemorySort ? 'yes' : 'no'} | ${result.serverMsMedian} | ${result.clientMsMedian} |`;

const HEADER = [
  '| query | plan (top down) | index used | returned | keys examined | docs examined | in-memory SORT | median ms (server) | median ms (client) |',
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
];

// Pune has a typical number of districts near it. New Delhi has the most in the country, so it is the worst case for
// a search that includes them, and the one the combinations below use.
const PUNE = 490;
const NEW_DELHI = 79;
const codes = (district) => `${district}, ${nearbyCodes(district).length} codes`;

const QUERIES = [
  ['one district (490)', { district: PUNE }],
  [`nearby, typical (${codes(PUNE)})`, { district: PUNE, nearby: true }],
  [`nearby, worst case (${codes(NEW_DELHI)})`, { district: NEW_DELHI, nearby: true }],
  ['nearby, worst case + skill', { district: NEW_DELHI, nearby: true, skill: 'welding' }],
  ['nearby, worst case + keyword', { district: NEW_DELHI, nearby: true, q: 'plumber' }],
  ['nearby, worst case, page 100', { district: NEW_DELHI, nearby: true, page: 100 }],
  ['location only', { location: 'pune' }],
  ['skill only', { skill: 'welding' }],
  ['location + skill', { location: 'pune', skill: 'welding' }],
  ['keyword only', { q: 'plumber' }],
  ['keyword + location', { q: 'plumber', location: 'pune' }],
  ['pay range (day, 600 to 900)', { period: 'day', minPay: 600, maxPay: 900 }],
  ['pay range, rare (day, 1700 to 1800)', { period: 'day', minPay: 1700, maxPay: 1800 }],
  ['sort by highest pay (day)', { period: 'day', sort: 'payHigh' }],
  ['default list, page 1', { page: 1 }],
  ['default list, page 500', { page: 500 }],
  ['default list, page 2000', { page: 2000 }],
];

const COUNTS = [
  [`count: nearby, worst case (${codes(NEW_DELHI)})`, apiQuery({ district: NEW_DELHI, nearby: true }).filter],
  ['count: open jobs (default list)', apiQuery({}).filter],
  ['count: location only', apiQuery({ location: 'pune' }).filter],
  ['count: skill only', apiQuery({ skill: 'welding' }).filter],
  ['count: keyword only', apiQuery({ q: 'plumber' }).filter],
  ['count: keyword + location', apiQuery({ q: 'plumber', location: 'pune' }).filter],
];

// The "what not to do" baseline: a case-insensitive regular expression on location, which cannot use an index to
// find matches. With a sort index and a limit, MongoDB can stop early once it has one page of matches, so a
// regex that matches nothing (the worst case) is measured too.
const regexQuery = (pattern = /pune/i) => {
  const base = apiQuery({});
  return { ...base, filter: { status: 'open', location: pattern } };
};

// Temporary indexes for comparing designs. They are created, used with hint(), and dropped again.
const EXPERIMENT_INDEXES = [
  { name: 'tmp_plan', keys: { status: 1, locationKey: 1, createdAt: -1 } },
  { name: 'tmp_plan_id', keys: { status: 1, locationKey: 1, createdAt: -1, _id: -1 } },
  { name: 'tmp_wrong_sort_first', keys: { createdAt: -1, status: 1, locationKey: 1 } },
  { name: 'tmp_wrong_no_sort', keys: { status: 1, locationKey: 1 } },
  { name: 'tmp_pay_equality_range', keys: { status: 1, 'pay.period': 1, 'pay.max': 1 } },
  { name: 'tmp_pay_esr', keys: { status: 1, 'pay.period': 1, createdAt: -1, 'pay.max': 1 } },
  { name: 'tmp_skill_plan', keys: { status: 1, skills: 1, createdAt: -1 } },
  { name: 'tmp_skill_plan_id', keys: { status: 1, skills: 1, createdAt: -1, _id: -1 } },
  { name: 'tmp_default_id', keys: { status: 1, createdAt: -1, _id: -1 } },
  { name: 'tmp_payhigh', keys: { status: 1, 'pay.period': 1, 'pay.max': -1, createdAt: -1, _id: -1 } },
  { name: 'tmp_district', keys: { status: 1, districtCode: 1, createdAt: -1, _id: -1 } },
];

const runExperiments = async () => {
  const existingIndexes = await Job.collection.indexes();
  const existing = new Set(existingIndexes.map((index) => index.name));
  for (const { name } of EXPERIMENT_INDEXES) {
    if (existing.has(name)) throw new Error(`Refusing to run ${SCRIPT}: the temporary index ${name} already exists. Nothing was changed.`);
  }

  // MongoDB will not build a second index with the same keys. If a real index already has them, hint that one
  // instead of creating a temporary copy. Only the indexes this function creates are ever dropped.
  const sameKeys = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const alias = {};
  const toCreate = [];
  for (const experiment of EXPERIMENT_INDEXES) {
    const real = existingIndexes.find((index) => sameKeys(index.key, experiment.keys));
    if (real) alias[experiment.name] = real.name;
    else toCreate.push(experiment);
  }
  const hintFor = (name) => alias[name] ?? name;

  const results = [];
  try {
    for (const { name, keys } of toCreate) await Job.collection.createIndex(keys, { name });

    const location = apiQuery({ location: 'pune' });
    for (const name of ['tmp_plan', 'tmp_plan_id', 'tmp_wrong_sort_first', 'tmp_wrong_no_sort']) {
      results.push(await measure(`location + newest, hint ${hintFor(name)}`, location, { hint: hintFor(name) }));
    }

    const skill = apiQuery({ skill: 'welding' });
    for (const name of ['tmp_skill_plan', 'tmp_skill_plan_id']) {
      results.push(await measure(`skill + newest, hint ${hintFor(name)}`, skill, { hint: hintFor(name) }));
    }

    // The unfiltered list (open jobs, newest first), at the first page and two deep ones.
    for (const page of [1, 500, 2000]) {
      const hint = hintFor('tmp_default_id');
      results.push(await measure(`default list page ${page}, hint ${hint}`, apiQuery({ page }), { hint }));
    }

    // Sorting by highest pay, with and without an index that matches the sort.
    const payHigh = apiQuery({ period: 'day', sort: 'payHigh' });
    results.push(await measure(`sort by highest pay (day), hint ${hintFor('tmp_payhigh')}`, payHigh, { hint: hintFor('tmp_payhigh') }));
    results.push(await measure('sort by highest pay (day), no hint (planner chooses)', payHigh));

    // Nearby districts can be served two ways: merge the newest jobs of each district, or walk all open jobs from the
    // newest and keep the ones that match. Which is cheaper depends on how many jobs match, so measure both, for a
    // typical and the worst district, and not only the one the planner picks.
    for (const district of [PUNE, NEW_DELHI]) {
      for (const page of [1, 100]) {
        for (const name of ['tmp_district', 'tmp_default_id']) {
          const label = `nearby (${codes(district)}) page ${page}, hint ${hintFor(name)}`;
          results.push(await measure(label, apiQuery({ district, nearby: true, page }), { hint: hintFor(name) }));
        }
      }
    }

    // A wide pay filter (matches most jobs) and a narrow one (matches few).
    const payFilters = [
      ['pay wide (day, 600 to 900)', { period: 'day', minPay: 600, maxPay: 900 }],
      ['pay narrow (day, 1300 to 1500)', { period: 'day', minPay: 1300, maxPay: 1500 }],
    ];
    for (const [label, params] of payFilters) {
      const pay = apiQuery(params);
      for (const name of ['tmp_pay_equality_range', 'tmp_pay_esr']) {
        results.push(await measure(`${label}, hint ${name}`, pay, { hint: name }));
      }
      results.push(await measure(`${label}, no hint (planner chooses, temp indexes present)`, pay));
    }
  } finally {
    for (const { name } of toCreate) {
      await Job.collection.dropIndex(name).catch(() => {}); // only ever drops the tmp_* indexes created above
    }
  }
  return results;
};

// Would a search by distance have been better than a list of nearby districts? The same search done both ways: open
// jobs near New Delhi, newest first, one page.
//
// 75 km is the distance the list was built with, and every district near New Delhi is on the list because of it
// (none only because of a shared border). So both ways must find the same jobs, and this checks that they do: a
// comparison between two different answers would say nothing.
const GEO_SCRATCH = 'jobs_geo_scratch';
const GEO_RADIUS_METRES = 75_000;
const EARTH_RADIUS_METRES = 6_378_100; // the one MongoDB uses
const COPY_BATCH = 5000;

export const runGeoExperiment = async () => {
  const { db } = mongoose.connection;
  if ((await db.listCollections({ name: GEO_SCRATCH }).toArray()).length > 0) {
    throw new Error(`Refusing to run ${SCRIPT}: the scratch collection ${GEO_SCRATCH} already exists. Nothing was changed.`);
  }

  // The centre of each district as [longitude, latitude]. Only the benchmark reads this file: the API has no
  // coordinates at all.
  const centres = JSON.parse(readFileSync(new URL('../../benchmarks/district-centres.json', import.meta.url), 'utf8'));
  const centre = centres[NEW_DELHI];
  const byDistrict = apiQuery({ district: NEW_DELHI, nearby: true });
  const { sort, limit } = byDistrict;
  const scratch = db.collection(GEO_SCRATCH);

  const geoNear = {
    $geoNear: {
      near: { type: 'Point', coordinates: centre },
      key: 'point',
      distanceField: 'metres',
      maxDistance: GEO_RADIUS_METRES,
      spherical: true,
      query: { status: 'open' },
    },
  };
  const byDistance = () => scratch.aggregate([geoNear, { $sort: sort }, { $limit: limit }]);
  // $geoNear always sorts by distance first, which this search then throws away. $geoWithin only filters, so it is
  // the strongest rival and has to be in the comparison too.
  const withinFilter = { status: 'open', point: { $geoWithin: { $centerSphere: [centre, GEO_RADIUS_METRES / EARTH_RADIUS_METRES] } } };
  const byArea = () => scratch.find(withinFilter).sort(sort).limit(limit);

  const ids = async (cursor) => (await cursor.toArray()).map((job) => String(job._id)).join();

  try {
    let batch = [];
    const flush = async () => {
      if (batch.length > 0) await scratch.insertMany(batch);
      batch = [];
    };
    for await (const job of Job.collection.find({})) {
      const coordinates = centres[job.districtCode];
      batch.push(coordinates ? { ...job, point: { type: 'Point', coordinates } } : job);
      if (batch.length === COPY_BATCH) await flush();
    }
    await flush();

    const results = [await measure(`nearby list with $in (${codes(NEW_DELHI)}), as the API does it`, byDistrict)];

    await scratch.createIndex({ point: '2dsphere' }, { name: 'geo_point' });
    results.push(await measureCursor('$geoNear, index {point: 2dsphere}', byDistance));
    await scratch.dropIndex('geo_point');

    await scratch.createIndex({ status: 1, point: '2dsphere' }, { name: 'geo_status_point' });
    results.push(await measureCursor('$geoNear, index {status, point: 2dsphere}', byDistance));
    results.push(await measureCursor('$geoWithin, index {status, point: 2dsphere}', byArea));

    const pages = [await ids(cursorFor(byDistrict)), await ids(byDistance()), await ids(byArea())];
    const totals = [
      await Job.collection.countDocuments(byDistrict.filter),
      (await scratch.aggregate([geoNear, { $count: 'n' }]).toArray())[0]?.n ?? 0,
      await scratch.countDocuments(withinFilter),
    ];
    return { results, totals, sameJobs: new Set(pages).size === 1 && new Set(totals).size === 1 };
  } finally {
    // Only ever this collection, which did not exist when the function started.
    await scratch.drop().catch((err) => console.error(`Could not remove the scratch collection ${GEO_SCRATCH}: ${err.message}`));
  }
};

const main = async () => {
  process.env.MONGOOSE_AUTO_INDEX ??= 'false';

  const uri = process.env.MONGODB_URI;
  const experiments = process.env.EXPERIMENTS === 'true';
  assertLocalHost(uri, { scriptName: SCRIPT });
  if (experiments) {
    assertSafeToRun(uri, { scriptName: SCRIPT });
    assertBenchDatabase(uri, { scriptName: SCRIPT });
  }

  await connectDatabase(uri);
  try {
    const stats = await mongoose.connection.db.command({ collStats: Job.collection.collectionName });
    const indexes = (await Job.collection.indexes()).map((index) => index.name);
    console.log(`Database: ${mongoose.connection.name}. Jobs: ${stats.count}. Indexes: ${indexes.join(', ')}.`);
    console.log(`Data size ${(stats.size / 1e6).toFixed(1)} MB, total index size ${(stats.totalIndexSize / 1e6).toFixed(1)} MB. Each query runs ${RUNS} times; the median is shown.\n`);

    const results = { queries: [], counts: [], experiments: [] };

    console.log(HEADER.join('\n'));
    for (const [name, params] of QUERIES) {
      const result = await attempt(name, () => measure(name, apiQuery(params)));
      results.queries.push(result);
      console.log(row(result));
    }
    const regexQueries = [
      ['BASELINE what not to do: case-insensitive regex on location', regexQuery()],
      ['what not to do, worst case: regex that matches nothing', regexQuery(/nowhere/i)],
    ];
    for (const [regexName, query] of regexQueries) {
      const regex = await attempt(regexName, () => measure(regexName, query));
      results.queries.push(regex);
      console.log(row(regex));
    }

    console.log('\n| count query | total | median ms (client) |\n| --- | --- | --- |');
    const allCounts = [...COUNTS, ['count: case-insensitive regex on location (what not to do)', { status: 'open', location: /pune/i }]];
    for (const [name, filter] of allCounts) {
      const result = await attempt(name, () => countTimings(name, filter));
      results.counts.push(result);
      console.log(countRow(result));
    }

    if (experiments) {
      console.log('\nExperiments with temporary indexes (created, used with hint, then dropped):\n');
      console.log(HEADER.join('\n'));
      results.experiments = await runExperiments();
      for (const result of results.experiments) console.log(row(result));
      console.log(`\nIndexes after the experiments: ${(await Job.collection.indexes()).map((index) => index.name).join(', ')}`);

      console.log('\nNearby districts against a search by distance (scratch collection, removed afterwards):\n');
      results.geo = await runGeoExperiment();
      console.log(HEADER.join('\n'));
      for (const result of results.geo.results) console.log(row(result));
      console.log(`\nMatching jobs with $in, $geoNear and $geoWithin: ${results.geo.totals.join(', ')}. Same jobs on the first page and the same totals: ${results.geo.sameJobs ? 'yes' : 'NO, so the times above do not compare the same search'}.`);
    }

    if (process.env.JSON_OUT) writeFileSync(process.env.JSON_OUT, JSON.stringify({ stats: { count: stats.count, indexes }, ...results }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
};

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
