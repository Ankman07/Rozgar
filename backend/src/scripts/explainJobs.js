// Read-only: runs a fixed list of job queries against the LOCAL benchmark database and prints what MongoDB did
// for each (explain "executionStats"). Run it directly:
//   node --env-file=.env src/scripts/explainJobs.js
// with MONGODB_URI=mongodb://localhost:27017/rozgar_bench_dev  (see src/scripts/README.md).
// JSON_OUT=path.json also writes the results to a file.
//
// The queries are built with the same buildJobQuery the API uses, so what is measured is what the API runs.
//
// With EXPERIMENTS=true it ALSO creates a few temporary indexes (named tmp_*), runs hinted queries against
// them to compare index designs, and drops them again in a finally block. That is the only write this script
// can do, so in that mode it additionally requires the same safety checks as the other scripts.
import { writeFileSync } from 'node:fs';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Job from '../models/Job.js';
import { assertBenchDatabase } from '../utils/benchSafety.js';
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

const measure = async (name, query, { hint } = {}) => {
  const explains = [];
  const clientMs = [];
  for (let run = 0; run < RUNS; run += 1) {
    explains.push(await cursorFor(query, hint).explain('executionStats'));
    const started = performance.now();
    await cursorFor(query, hint).toArray();
    clientMs.push(performance.now() - started);
  }

  const first = explains[0];
  const { stages, indexes } = walkPlan(first.queryPlanner.winningPlan);
  return {
    name,
    plan: stages.join(' > '),
    indexes: [...new Set(indexes)].join(', ') || '-',
    nReturned: first.executionStats.nReturned,
    keysExamined: first.executionStats.totalKeysExamined,
    docsExamined: first.executionStats.totalDocsExamined,
    inMemorySort: stages.includes('SORT'),
    serverMsMedian: median(explains.map((explain) => explain.executionStats.executionTimeMillis)),
    clientMsMedian: Number(median(clientMs).toFixed(1)),
  };
};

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

const row = (result) =>
  `| ${result.name} | ${result.plan} | ${result.indexes} | ${result.nReturned} | ${result.keysExamined} | ${result.docsExamined} | ${result.inMemorySort ? 'yes' : 'no'} | ${result.serverMsMedian} | ${result.clientMsMedian} |`;

const HEADER = [
  '| query | plan (top down) | index used | returned | keys examined | docs examined | in-memory SORT | median ms (server) | median ms (client) |',
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
];

const QUERIES = [
  ['location only', { location: 'pune' }],
  ['skill only', { skill: 'welding' }],
  ['location + skill', { location: 'pune', skill: 'welding' }],
  ['keyword only', { q: 'plumber' }],
  ['keyword + location', { q: 'plumber', location: 'pune' }],
  ['pay range (day, 600 to 900)', { period: 'day', minPay: 600, maxPay: 900 }],
  ['default list, page 1', { page: 1 }],
  ['default list, page 500', { page: 500 }],
  ['default list, page 2000', { page: 2000 }],
];

const COUNTS = [
  ['count: open jobs (default list)', apiQuery({}).filter],
  ['count: location only', apiQuery({ location: 'pune' }).filter],
  ['count: skill only', apiQuery({ skill: 'welding' }).filter],
  ['count: keyword only', apiQuery({ q: 'plumber' }).filter],
  ['count: keyword + location', apiQuery({ q: 'plumber', location: 'pune' }).filter],
];

// The "what not to do" baseline: a case-insensitive regular expression on location, which cannot use an index.
const regexQuery = () => {
  const base = apiQuery({});
  return { ...base, filter: { status: 'open', location: /pune/i } };
};

// Temporary indexes for comparing designs. They are created, used with hint(), and dropped again.
const EXPERIMENT_INDEXES = [
  { name: 'tmp_plan', keys: { status: 1, locationKey: 1, createdAt: -1 } },
  { name: 'tmp_plan_id', keys: { status: 1, locationKey: 1, createdAt: -1, _id: -1 } },
  { name: 'tmp_wrong_sort_first', keys: { createdAt: -1, status: 1, locationKey: 1 } },
  { name: 'tmp_wrong_no_sort', keys: { status: 1, locationKey: 1 } },
  { name: 'tmp_pay_equality_range', keys: { status: 1, 'pay.period': 1, 'pay.max': 1 } },
  { name: 'tmp_pay_esr', keys: { status: 1, 'pay.period': 1, createdAt: -1, 'pay.max': 1 } },
];

const runExperiments = async () => {
  const existing = new Set((await Job.collection.indexes()).map((index) => index.name));
  for (const { name } of EXPERIMENT_INDEXES) {
    if (existing.has(name)) throw new Error(`Refusing to run ${SCRIPT}: the temporary index ${name} already exists. Nothing was changed.`);
  }

  const results = [];
  try {
    for (const { name, keys } of EXPERIMENT_INDEXES) await Job.collection.createIndex(keys, { name });

    const location = apiQuery({ location: 'pune' });
    for (const name of ['tmp_plan', 'tmp_plan_id', 'tmp_wrong_sort_first', 'tmp_wrong_no_sort']) {
      results.push(await measure(`location + newest, hint ${name}`, location, { hint: name }));
    }

    const pay = apiQuery({ period: 'day', minPay: 600, maxPay: 900 });
    for (const name of ['tmp_pay_equality_range', 'tmp_pay_esr']) {
      results.push(await measure(`pay range, hint ${name}`, pay, { hint: name }));
    }
    results.push(await measure('pay range, no hint (planner chooses, temp indexes present)', pay));
  } finally {
    for (const { name } of EXPERIMENT_INDEXES) {
      await Job.collection.dropIndex(name).catch(() => {}); // only ever drops the tmp_* indexes created above
    }
  }
  return results;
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
      const result = await measure(name, apiQuery(params));
      results.queries.push(result);
      console.log(row(result));
    }
    const regex = await measure('BASELINE what not to do: case-insensitive regex on location', regexQuery());
    results.queries.push(regex);
    console.log(row(regex));

    console.log('\n| count query | total | median ms (client) |\n| --- | --- | --- |');
    for (const [name, filter] of COUNTS) {
      const result = await countTimings(name, filter);
      results.counts.push(result);
      console.log(`| ${result.name} | ${result.total} | ${result.clientMsMedian} |`);
    }

    if (experiments) {
      console.log('\nExperiments with temporary indexes (created, used with hint, then dropped):\n');
      console.log(HEADER.join('\n'));
      results.experiments = await runExperiments();
      for (const result of results.experiments) console.log(row(result));
      console.log(`\nIndexes after the experiments: ${(await Job.collection.indexes()).map((index) => index.name).join(', ')}`);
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
