import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCache, jitterTtl, parseCacheTtl, VERSION_KEY } from './cache.js';

// A stand-in for the Redis client: an in-memory map that records what it was asked to do.
const fakeClient = () => {
  const data = new Map();
  const calls = [];
  return {
    data,
    calls,
    async get(key) {
      calls.push(['get', key]);
      return data.get(key) ?? null;
    },
    async set(key, value, options) {
      calls.push(['set', key, options]);
      data.set(key, value);
      return 'OK';
    },
    async incr(key) {
      calls.push(['incr', key]);
      const next = Number(data.get(key) ?? 0) + 1;
      data.set(key, String(next));
      return next;
    },
  };
};

const quiet = { warn() {} };
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('TTL jitter stays within plus or minus 10%', () => {
  assert.equal(jitterTtl(60, () => 0), 54); // the lowest it can go
  assert.equal(jitterTtl(60, () => 0.5), 60);
  assert.equal(jitterTtl(60, () => 1), 66); // the highest it can go
  for (let i = 0; i < 2000; i += 1) {
    const ttl = jitterTtl(60);
    assert.ok(ttl >= 54 && ttl <= 66, `ttl ${ttl} is out of bounds`);
  }
  assert.equal(jitterTtl(1, () => 0), 1); // never less than one second
});

test('jitter really spreads the values', () => {
  const seen = new Set(Array.from({ length: 500 }, () => jitterTtl(60)));
  assert.ok(seen.size >= 8, `only ${seen.size} different TTLs`);
});

test('CACHE_TTL_SECONDS: default 60, whole numbers from 1 to 86400, anything else is refused', () => {
  assert.equal(parseCacheTtl(undefined), 60);
  assert.equal(parseCacheTtl(''), 60);
  assert.equal(parseCacheTtl('30'), 30);
  for (const bad of ['0', '-5', '1.5', 'abc', '86401']) assert.throws(() => parseCacheTtl(bad), /CACHE_TTL_SECONDS/, bad);
});

test('wrap: a miss runs the loader and stores the value, the next call is a hit', async () => {
  const client = fakeClient();
  const cache = createCache({ client, log: quiet });
  let loads = 0;
  const loader = async () => ({ n: ++loads, text: 'hello' });

  const first = await cache.wrap('rozgar:test:a', loader);
  assert.deepEqual(first, { value: { n: 1, text: 'hello' }, cache: 'MISS' });

  const second = await cache.wrap('rozgar:test:a', loader);
  assert.deepEqual(second, { value: { n: 1, text: 'hello' }, cache: 'HIT' });
  assert.equal(loads, 1);
});

test('wrap: the value is stored with an expiry that has jitter, using the new expiration option', async () => {
  const client = fakeClient();
  const cache = createCache({ client, ttlSeconds: 60, log: quiet });
  await cache.wrap('rozgar:test:a', async () => 1);
  const [, , options] = client.calls.find(([name]) => name === 'set');
  assert.equal(options.expiration.type, 'EX');
  assert.ok(options.expiration.value >= 54 && options.expiration.value <= 66);
});

test('wrap: a cached value comes back identical to the freshly loaded one, byte for byte', async () => {
  const client = fakeClient();
  const cache = createCache({ client, log: quiet });
  const document = { _id: '6af4', createdAt: '2026-11-11T07:14:28.514Z', skills: ['welding'], pay: { min: 500, max: 800, period: 'day' }, postedBy: { companyName: 'Acme' } };
  const fresh = (await cache.wrap('rozgar:test:doc', async () => document)).value;
  const cached = (await cache.wrap('rozgar:test:doc', async () => ({ unused: true }))).value;
  assert.equal(JSON.stringify(cached), JSON.stringify(fresh));
});

test('wrap: 20 concurrent calls for one key run the loader once (single-flight)', async () => {
  const cache = createCache({ client: fakeClient(), log: quiet });
  let loads = 0;
  const loader = async () => {
    loads += 1;
    await sleep(30); // slow enough that all 20 calls arrive while it is running
    return 'result';
  };
  const results = await Promise.all(Array.from({ length: 20 }, () => cache.wrap('rozgar:test:hot', loader)));
  assert.equal(loads, 1);
  assert.ok(results.every((r) => r.value === 'result'));
});

test('wrap: different keys load separately', async () => {
  const cache = createCache({ client: fakeClient(), log: quiet });
  let loads = 0;
  await Promise.all(['a', 'b', 'c'].map((key) => cache.wrap(`rozgar:test:${key}`, async () => ++loads)));
  assert.equal(loads, 3);
});

test('wrap: single-flight also protects the database while Redis is unreachable', async () => {
  const cache = createCache({ client: fakeClient(), isReady: () => false, log: quiet });
  let loads = 0;
  const loader = async () => {
    loads += 1;
    await sleep(20);
    return 'x';
  };
  const results = await Promise.all(Array.from({ length: 10 }, () => cache.wrap('rozgar:test:k', loader)));
  assert.equal(loads, 1);
  assert.ok(results.every((r) => r.cache === 'BYPASS'));
});

test('wrap with bypass never touches Redis but still shares one load', async () => {
  const client = fakeClient();
  const cache = createCache({ client, log: quiet });
  let loads = 0;
  const loader = async () => {
    loads += 1;
    await sleep(20);
    return 'v';
  };
  const results = await Promise.all(Array.from({ length: 8 }, () => cache.wrap('rozgar:test:k', loader, { bypass: true })));
  assert.equal(loads, 1);
  assert.ok(results.every((r) => r.cache === 'BYPASS'));
  assert.equal(client.calls.length, 0);
});

test('wrap: after the shared load finishes, the next call starts a new one', async () => {
  const cache = createCache({ client: fakeClient(), isReady: () => false, log: quiet });
  let loads = 0;
  await cache.wrap('rozgar:test:k', async () => ++loads);
  await cache.wrap('rozgar:test:k', async () => ++loads);
  assert.equal(loads, 2);
});

test('a client that throws still gives the loader result, never an error', async () => {
  const broken = {
    async get() {
      throw new Error('connection refused');
    },
    async set() {
      throw new Error('connection refused');
    },
    async incr() {
      throw new Error('connection refused');
    },
  };
  const cache = createCache({ client: broken, log: quiet });
  assert.deepEqual(await cache.wrap('rozgar:test:a', async () => 'from database'), { value: 'from database', cache: 'BYPASS' });
  assert.equal(await cache.get('rozgar:test:a'), null);
  assert.equal(await cache.set('rozgar:test:a', 'x'), false);
  assert.equal(await cache.getVersion(), null);
  assert.equal(await cache.incrVersion(), null);
});

test('a client that hangs is given up on after the timeout, and the loader result is returned', async () => {
  const hanging = { get: () => new Promise(() => {}), set: () => new Promise(() => {}), incr: () => new Promise(() => {}) };
  const cache = createCache({ client: hanging, timeoutMs: 40, log: quiet });

  const started = Date.now();
  const result = await cache.wrap('rozgar:test:a', async () => 'from database');
  const elapsed = Date.now() - started;

  assert.deepEqual(result, { value: 'from database', cache: 'BYPASS' });
  assert.ok(elapsed >= 30 && elapsed < 400, `took ${elapsed} ms`);
});

test('a client that is slow to store still does not block longer than the timeout', async () => {
  const slowSet = { ...fakeClient(), set: () => new Promise(() => {}) };
  const cache = createCache({ client: slowSet, timeoutMs: 40, log: quiet });
  const started = Date.now();
  const result = await cache.wrap('rozgar:test:a', async () => 'v');
  assert.equal(result.value, 'v');
  assert.equal(result.cache, 'MISS'); // Redis answered the read; only the store gave up
  assert.ok(Date.now() - started < 400);
});

test('an oversized value is returned but not stored', async () => {
  const client = fakeClient();
  const cache = createCache({ client, maxBytes: 100, log: quiet });
  const big = { text: 'x'.repeat(500) };
  const result = await cache.wrap('rozgar:test:big', async () => big);
  assert.deepEqual(result.value, big);
  assert.equal(client.calls.some(([name]) => name === 'set'), false);
  assert.equal(client.data.size, 0);
});

test('a value just under the limit is stored', async () => {
  const client = fakeClient();
  const cache = createCache({ client, maxBytes: 100, log: quiet });
  await cache.wrap('rozgar:test:small', async () => ({ t: 'x'.repeat(20) }));
  assert.equal(client.calls.some(([name]) => name === 'set'), true);
});

test('a loader error is passed on and is not cached', async () => {
  const client = fakeClient();
  const cache = createCache({ client, log: quiet });
  await assert.rejects(() => cache.wrap('rozgar:test:a', async () => {
    throw new Error('database down');
  }), /database down/);
  assert.equal(client.data.size, 0);
  assert.deepEqual(await cache.wrap('rozgar:test:a', async () => 'ok'), { value: 'ok', cache: 'MISS' }); // not stuck
});

test('a damaged cache entry is treated as a miss and replaced', async () => {
  const client = fakeClient();
  client.data.set('rozgar:test:a', '{not json');
  const cache = createCache({ client, log: quiet });
  const result = await cache.wrap('rozgar:test:a', async () => ({ fine: true }));
  assert.deepEqual(result, { value: { fine: true }, cache: 'MISS' });
  assert.equal(client.data.get('rozgar:test:a'), '{"fine":true}');
});

test('a cache with no client is simply off: it loads and says BYPASS', async () => {
  const cache = createCache({ log: quiet });
  assert.equal(cache.enabled, false);
  assert.deepEqual(await cache.wrap('rozgar:test:a', async () => 1), { value: 1, cache: 'BYPASS' });
  assert.equal(await cache.getVersion(), null);
  assert.equal(await cache.incrVersion(), null);
});

test('when Redis is not ready the client is not even called', async () => {
  const client = fakeClient();
  const cache = createCache({ client, isReady: () => false, log: quiet });
  const result = await cache.wrap('rozgar:test:a', async () => 'v');
  assert.equal(result.cache, 'BYPASS');
  assert.equal(client.calls.length, 0);
});

test('version: starts at 0, each bump adds one, and the key is the documented one', async () => {
  const client = fakeClient();
  const cache = createCache({ client, log: quiet });
  assert.equal(await cache.getVersion(), 0);
  assert.equal(await cache.incrVersion(), 1);
  assert.equal(await cache.incrVersion(), 2);
  assert.equal(await cache.getVersion(), 2);
  assert.equal(VERSION_KEY, 'rozgar:jobs:version');
  assert.ok(client.calls.every(([, key]) => key.startsWith('rozgar:')));
});

test('during an outage the log gets one warning, not one per request', async () => {
  const warnings = [];
  const broken = {
    async get() {
      throw new Error('connection refused');
    },
  };
  const cache = createCache({ client: broken, log: { warn: (message) => warnings.push(message) } });
  for (let i = 0; i < 60; i += 1) await cache.wrap(`rozgar:test:${i}`, async () => i);
  assert.equal(warnings.length, 1);
});

test('get and set round-trip, and set takes an object', async () => {
  const cache = createCache({ client: fakeClient(), log: quiet });
  assert.equal(await cache.get('rozgar:test:x'), null);
  assert.equal(await cache.set('rozgar:test:x', { a: 1 }, 30), true);
  assert.equal(await cache.get('rozgar:test:x'), '{"a":1}');
});
