// Benchmark for GET /api/jobs, to measure what the Redis cache really buys. Run it directly, from backend/:
//   node benchmarks/jobsList.js
// Options: --scenarios A,B,C,D   --duration 30   --connections 50   --warmup 5   --runs 3   --no-shapes   --no-login-burst
//   --path "/api/jobs?district=79&nearby=true"   measure this one search instead of the query mix. A is then every
//     request answered by the database, B every request answered by the cache, and "each shape alone" a real MISS
//     (database plus storing the answer) next to a HIT.
// Environment: TARGET_URL (default http://localhost:5100), BENCH_MONGODB_URI (default rozgar_bench_dev),
//   REDIS_URL (default redis://localhost:6379), REDIS_CONTAINER (default rozgar-redis), BENCH_OUT_DIR.
//
// It starts the API itself for each scenario (so it can switch Redis on and off) with the rate limits turned
// up through the same environment variables the app reads, so the benchmark measures the cache and not the
// limiter. It only ever talks to a local API, a local MongoDB named rozgar_bench_dev and a local Redis.
//
// The query mix: 40 shapes (see lib.js) drawn with a skewed distribution, from a seeded generator, so a
// run is repeatable. A single hot URL would be answered from the cache almost every time and overstate it.
//
// Scenarios, each repeated RUNS times after a WARMUP-second warm-up, reporting the median of the runs:
//   A  no cache (the API started without REDIS_URL)
//   B  cache on, warm
//   C  cache on, while one job is patched through the API every second (writes invalidate the cache)
//   D  cache on, and the Redis container is stopped 10 seconds into the run
//
// Limits of this setup (also printed with the results): the load generator and the API share one machine and
// compete for CPU, and autocannon sends the next request as soon as an answer returns, which hides the queueing
// delay that a real traffic pattern would show.
import autocannon from 'autocannon';
import { execFile, spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { createClient } from 'redis';
import { assertBenchDatabase } from '../src/utils/benchSafety.js';
import { assertLocalHost, assertLocalRedisUrl, assertLocalUrl, isMainModule } from '../src/utils/safety.js';
import { hitRatio, makePicker, median, medianOfRuns, percentile, SHAPES, shapeWeights } from './lib.js';

const SCRIPT = 'jobsList benchmark';
const BACKEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = promisify(execFile);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const argValue = (name, fallback) => {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : process.argv[index + 1];
};
const hasFlag = (name) => process.argv.includes(`--${name}`);

const settings = {
  targetUrl: process.env.TARGET_URL ?? 'http://localhost:5100',
  mongoUri: process.env.BENCH_MONGODB_URI ?? 'mongodb://localhost:27017/rozgar_bench_dev',
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6379',
  redisContainer: process.env.REDIS_CONTAINER ?? 'rozgar-redis',
  outDir: process.env.BENCH_OUT_DIR ?? path.join(os.tmpdir(), 'rozgar-bench'),
  scenarios: argValue('scenarios', 'A,B,C,D').split(',').filter((name) => name && name !== 'none'),
  duration: Number(argValue('duration', 30)),
  connections: Number(argValue('connections', 50)),
  warmup: Number(argValue('warmup', 5)),
  runs: Number(argValue('runs', 3)),
  shapes: !hasFlag('no-shapes'),
  loginBurst: !hasFlag('no-login-burst'),
  path: argValue('path', null),
};
// The searches to send. SHAPES itself stays as it is, so new runs of the mix compare with the ones in docs/metrics.md.
const searches = settings.path === null ? SHAPES : [settings.path];

const SCENARIOS = {
  A: { title: 'No cache (API started without REDIS_URL)', redis: false },
  B: { title: 'Cache on, warm', redis: true },
  C: { title: 'Cache on, with one job patched per second', redis: true, writes: true },
  D: { title: 'Cache on, Redis stopped 10 s into the run', redis: true, stopRedisAt: 10 },
};

// ---- starting and stopping the API ----------------------------------------------------------------------

// Starts the API as a child process. Rate limits are raised unless `defaultLimits` is set.
const startServer = async ({ withRedis, defaultLimits = false }) => {
  const port = new URL(settings.targetUrl).port || '80';
  const env = { ...process.env, MONGODB_URI: settings.mongoUri, MONGOOSE_AUTO_INDEX: 'false', PORT: port, CACHE_TTL_SECONDS: '60' };
  delete env.REDIS_URL;
  delete env.TRUST_PROXY;
  if (withRedis) env.REDIS_URL = settings.redisUrl;
  if (!defaultLimits) {
    for (const name of ['API', 'LOGIN_IP', 'LOGIN_FAILED', 'REGISTER']) env[`RATE_LIMIT_${name}_MAX`] = '100000000';
  }

  const log = [];
  const child = spawn(process.execPath, ['--env-file=.env', 'src/server.js'], { cwd: BACKEND_DIR, env });
  const collect = (chunk) => log.push(...chunk.toString().split('\n').filter(Boolean));
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  const exited = new Promise((resolve) => child.once('exit', resolve));
  const stop = async () => {
    child.kill();
    await Promise.race([exited, sleep(3000)]);
    await sleep(300); // let the port be released
  };

  // Wait for the API, and, when Redis is wanted, until it is actually using it.
  for (let i = 0; i < 100; i += 1) {
    try {
      const health = await fetch(`${settings.targetUrl}/api/health`);
      if (health.ok) break;
    } catch {
      // not up yet
    }
    if (child.exitCode !== null) throw new Error(`The API exited at start-up:\n${log.join('\n')}`);
    await sleep(200);
  }
  const server = { child, log, stop };
  if (withRedis) await waitForCache(server);
  return server;
};

const waitForCache = async (server, seconds = 30) => {
  for (let i = 0; i < seconds * 5; i += 1) {
    const response = await fetch(`${settings.targetUrl}/api/jobs?limit=1`).catch(() => null);
    if (response && response.headers.get('x-cache') && response.headers.get('x-cache') !== 'BYPASS') return;
    await sleep(200);
  }
  throw new Error(`The API did not start using Redis within ${seconds} s:\n${server.log.join('\n')}`);
};

// ---- Redis ------------------------------------------------------------------------------------------------

// Moves the cache to a new version (the same thing a job write does), so everything cached so far is unreachable.
const bumpVersion = async () => {
  const client = createClient({ url: settings.redisUrl, socket: { connectTimeout: 2000, reconnectStrategy: false } });
  client.on('error', () => {});
  await client.connect();
  try {
    return await client.incr('rozgar:jobs:version');
  } finally {
    await client.close();
  }
};

const redisVersion = async () => {
  const client = createClient({ url: settings.redisUrl, socket: { connectTimeout: 2000, reconnectStrategy: false } });
  client.on('error', () => {});
  await client.connect();
  try {
    return /redis_version:(\S+)/.exec(await client.info('server'))?.[1] ?? 'unknown';
  } finally {
    await client.close();
  }
};

const stopRedis = () => run('docker', ['stop', settings.redisContainer]);
const startRedis = () => run('docker', ['start', settings.redisContainer]);

// ---- load -------------------------------------------------------------------------------------------------

// One autocannon run. Returns what was measured. Percentiles are computed from every response time (autocannon
// itself reports p97.5 and p99, not p95).
const runLoad = async ({ duration, picker }) => {
  const counts = { hit: 0, miss: 0, bypass: 0, none: 0 };
  const statuses = {};
  const times = [];

  const instance = autocannon({
    url: settings.targetUrl,
    connections: settings.connections,
    duration,
    timeout: 10,
    requests: [
      {
        method: 'GET',
        setupRequest: (request) => {
          request.path = picker();
          return request;
        },
        onResponse: (status, body, context, headers) => {
          statuses[status] = (statuses[status] ?? 0) + 1;
          // autocannon keeps header names as the server sent them ("X-Cache"), so look the name up in any case.
          const name = Object.keys(headers).find((key) => key.toLowerCase() === 'x-cache');
          const cache = String(name ? headers[name] : '').toLowerCase();
          counts[cache in counts ? cache : 'none'] += 1;
        },
      },
    ],
  });
  instance.on('response', (client, statusCode, resBytes, responseTime) => times.push(responseTime));
  const result = await instance;

  const status5xx = Object.entries(statuses).reduce((sum, [code, n]) => sum + (Number(code) >= 500 ? n : 0), 0);
  return {
    responses: times.length,
    rps: times.length / duration,
    p50: percentile(times, 50),
    p95: percentile(times, 95),
    p99: percentile(times, 99),
    maxMs: percentile(times, 100),
    errors: result.errors + result.timeouts,
    non2xx: result.non2xx,
    status5xx,
    hit: counts.hit,
    miss: counts.miss,
    bypass: counts.bypass,
    // hit / (hit + miss): of the requests that went through the cache. It ignores requests served while Redis was
    // unreachable, so it is shown next to the share of responses that bypassed the cache altogether.
    hitRatio: hitRatio(counts),
    bypassShare: times.length === 0 ? null : counts.bypass / times.length,
  };
};

// Patches one job once a second through the API, to show how writes lower the hit ratio. Uses a contractor
// created through the API on the benchmark database, and removes it (and its job) afterwards.
const setupWriter = async () => {
  const base = settings.targetUrl;
  const json = { 'Content-Type': 'application/json' };
  const email = `bench-${Date.now()}@example.com`;
  const registered = await (
    await fetch(`${base}/api/auth/register`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email, password: 'benchmark pass phrase', role: 'contractor', profile: { companyName: 'Benchmark Co', businessType: 'Benchmark', contactDetails: 'bench' } }),
    })
  ).json();
  const auth = { ...json, Authorization: `Bearer ${registered.token}` };
  const job = await (await fetch(`${base}/api/jobs`, { method: 'POST', headers: auth, body: JSON.stringify({ title: 'Benchmark job', description: 'Patched once a second', location: 'Pune' }) })).json();

  let count = 0;
  let timer = null;
  return {
    start() {
      timer = setInterval(async () => {
        const response = await fetch(`${base}/api/jobs/${job._id}`, { method: 'PATCH', headers: auth, body: JSON.stringify({ description: `Patched ${Date.now()}` }) }).catch(() => null);
        if (response?.ok) count += 1;
      }, 1000);
    },
    stop() {
      clearInterval(timer);
      return count;
    },
    async cleanup() {
      await fetch(`${base}/api/contractors/${registered.user.profile}`, { method: 'DELETE', headers: auth }).catch(() => {});
    },
  };
};

// ---- scenarios --------------------------------------------------------------------------------------------

const runScenario = async (name) => {
  const config = SCENARIOS[name];
  console.log(`\n=== Scenario ${name}: ${config.title}`);
  const server = await startServer({ withRedis: config.redis });
  const writer = config.writes ? await setupWriter() : null;
  const runs = [];
  try {
    for (let i = 0; i < settings.runs; i += 1) {
      if (config.redis) {
        await startRedis().catch(() => {}); // already running is fine
        await waitForCache(server);
        await bumpVersion(); // every run starts from an empty cache and the same state
      }
      await runLoad({ duration: settings.warmup, picker: makePicker(1000 + i, searches) }); // warm-up, not measured

      writer?.start();
      const stopTimer = config.stopRedisAt ? setTimeout(() => stopRedis().catch(() => {}), config.stopRedisAt * 1000) : null;
      const logBefore = server.log.length;
      const metrics = await runLoad({ duration: settings.duration, picker: makePicker(2000 + i, searches) });
      if (stopTimer) clearTimeout(stopTimer);
      if (writer) metrics.writes = writer.stop();
      metrics.logLines = server.log.length - logBefore;
      runs.push(metrics);

      console.log(
        `  run ${i + 1}: ${metrics.rps.toFixed(0)} req/s, p50 ${metrics.p50} ms, p95 ${metrics.p95} ms, p99 ${metrics.p99} ms, errors ${metrics.errors}, 5xx ${metrics.status5xx}, ` +
          `hit ratio ${metrics.hitRatio === null ? 'n/a' : (metrics.hitRatio * 100).toFixed(1) + '%'}, bypassed ${(metrics.bypassShare * 100).toFixed(1)}%`
      );
      if (config.stopRedisAt) await startRedis().catch(() => {});
    }
  } finally {
    await writer?.cleanup();
    await server.stop();
  }
  return { name, title: config.title, runs, median: medianOfRuns(runs) };
};

// Each query shape alone: the first request after a version bump is a MISS (the database answers), the second
// is a HIT. 5 repeats, median.
const measureShapes = async () => {
  console.log('\n=== Each query shape alone, cold (MISS) and warm (HIT)');
  const server = await startServer({ withRedis: true });
  const rows = [];
  try {
    await waitForCache(server);
    for (const shape of searches) {
      const cold = [];
      const warm = [];
      let coldOk = 0;
      let warmOk = 0;
      for (let i = 0; i < 5; i += 1) {
        await bumpVersion();
        for (const [times, expected] of [[cold, 'MISS'], [warm, 'HIT']]) {
          const started = performance.now();
          const response = await fetch(`${settings.targetUrl}${shape}`);
          await response.arrayBuffer();
          times.push(performance.now() - started);
          if (response.headers.get('x-cache') === expected) (expected === 'MISS' ? (coldOk += 1) : (warmOk += 1));
        }
      }
      rows.push({ shape, coldMs: median(cold), warmMs: median(warm), gainMs: median(cold) - median(warm), coldIsMiss: coldOk, warmIsHit: warmOk });
      console.log(`  ${shape.padEnd(48)} cold ${median(cold).toFixed(1).padStart(6)} ms   warm ${median(warm).toFixed(1).padStart(5)} ms`);
    }
  } finally {
    await server.stop();
  }
  return rows;
};

// The login limiter, once, with the default limits: wrong passwords until the limiter answers 429.
const loginBurst = async () => {
  console.log('\n=== Login burst against the default limits (not part of the latency table)');
  // Rate limit counters live in Redis and outlast the API process. The earlier steps sent hundreds of requests from
  // this address, which would count against the default 300 per 60 s of this server and make its readiness check
  // see 429s. Waiting out the window makes the burst start from a clean count without deleting any keys.
  console.log('  waiting 61 s so earlier requests fall out of the default 60 s window');
  await sleep(61_000);
  const server = await startServer({ withRedis: true, defaultLimits: true });
  const email = `burst-${Date.now()}@example.com`;
  const attempts = [];
  try {
    for (let i = 1; i <= 7; i += 1) {
      const response = await fetch(`${settings.targetUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: 'wrong password' }),
      });
      const body = await response.json();
      attempts.push({ attempt: i, status: response.status, retryAfter: response.headers.get('retry-after'), error: body.error });
      console.log(`  attempt ${i}: ${response.status}${response.status === 429 ? `, Retry-After ${response.headers.get('retry-after')} s, "${body.error}"` : ''}`);
    }
  } finally {
    await server.stop();
  }
  return attempts;
};

// ---- main -------------------------------------------------------------------------------------------------

const fmt = (n, digits = 0) => (n === null || n === undefined ? 'n/a' : Number(n).toFixed(digits));

const main = async () => {
  // Refuse anything that is not local, before starting anything.
  assertLocalUrl(settings.targetUrl, { scriptName: SCRIPT });
  assertLocalHost(settings.mongoUri, { scriptName: SCRIPT });
  assertBenchDatabase(settings.mongoUri, { scriptName: SCRIPT });
  if (process.env.REDIS_URL) assertLocalRedisUrl(process.env.REDIS_URL, { scriptName: SCRIPT });
  assertLocalRedisUrl(settings.redisUrl, { scriptName: SCRIPT });
  for (const name of settings.scenarios) if (!SCENARIOS[name]) throw new Error(`Unknown scenario "${name}". Use A, B, C or D.`);
  // The path is glued to the target address, so anything but a path on this API could end up on another host.
  if (settings.path !== null && !/^\/api\/jobs(\?|$)/.test(settings.path ?? '')) throw new Error('--path must start with /api/jobs, for example "/api/jobs?district=79&nearby=true".');

  mkdirSync(settings.outDir, { recursive: true });
  const environment = {
    cpu: `${os.cpus()[0].model.trim()} (${os.cpus().length} threads)`,
    ramGb: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
    os: `${os.type()} ${os.release()}`,
    node: process.version,
    redis: await redisVersion().catch(() => 'unreachable'),
    settings: { duration: settings.duration, connections: settings.connections, warmup: settings.warmup, runs: settings.runs },
    queryMix: settings.path ? { path: settings.path } : { shapes: SHAPES.length, topShapeShare: Number(shapeWeights()[0].toFixed(3)), top5Share: Number(shapeWeights().slice(0, 5).reduce((a, b) => a + b, 0).toFixed(3)) },
  };
  console.log('Environment:', JSON.stringify(environment));

  const results = { environment, scenarios: [], shapes: [], loginBurst: [] };
  for (const name of settings.scenarios) results.scenarios.push(await runScenario(name));
  if (settings.shapes) results.shapes = await measureShapes();
  if (settings.loginBurst) results.loginBurst = await loginBurst();

  writeFileSync(path.join(settings.outDir, 'results.json'), JSON.stringify(results, null, 2));

  console.log('\n| scenario | req/s | p50 ms | p95 ms | p99 ms | max ms | errors | 5xx | hit ratio | bypassed |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const s of results.scenarios) {
    const m = s.median;
    const ratio = m.hitRatio === undefined || m.hitRatio === null ? 'n/a' : `${fmt(m.hitRatio * 100, 1)}%`;
    console.log(`| ${s.name}: ${s.title} | ${fmt(m.rps)} | ${fmt(m.p50, 1)} | ${fmt(m.p95, 1)} | ${fmt(m.p99, 1)} | ${fmt(m.maxMs, 0)} | ${fmt(m.errors)} | ${fmt(m.status5xx)} | ${ratio} | ${fmt(m.bypassShare * 100, 1)}% |`);
  }
  console.log(`\nResults written to ${path.join(settings.outDir, 'results.json')}`);
};

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
