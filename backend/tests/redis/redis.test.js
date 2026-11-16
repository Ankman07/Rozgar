import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { clearDatabase } from '../helpers/db.js';
import { makeAccount, makeJob } from '../helpers/factories.js';
import { authed } from '../helpers/auth.js';
import { connectForTests, keysWithPrefix, newRunPrefix, removeKeysWithPrefix, testRedisUrl } from '../helpers/redis.js';

// These talk to a REAL Redis. They run only when TEST_REDIS_URL is set (to a localhost address; anything else is
// refused when this file loads). Every key they write lives under one random namespace that starts with rozgar:,
// and they delete exactly that namespace at the end, using SCAN and UNLINK.

const url = testRedisUrl();
const xcache = (response) => response.headers['x-cache'];

describe.skipIf(!url)('with a real Redis', () => {
  const prefix = newRunPrefix();
  let redis;

  beforeAll(async () => {
    redis = await connectForTests(url);
  });
  afterAll(async () => {
    if (redis) {
      await removeKeysWithPrefix(redis.client, prefix);
      await redis.close();
    }
  });
  beforeEach(clearDatabase);

  // Rate limit counters live in Redis, so they would carry over from one test to the next. Each test therefore gets
  // its own counter namespace (all under this run's prefix, so cleanup still removes them), unless it asks for a
  // shared one by passing the same `keyPrefix` to two apps.
  let counterNamespace = 0;
  const nextCounterPrefix = () => `${prefix}:rl-${(counterNamespace += 1)}`;
  const appWithRealRedis = ({ keyPrefix = nextCounterPrefix(), ...options } = {}) =>
    buildTestApp({ redisClient: redis.client, cacheOptions: { prefix: `${prefix}:jobs` }, redis, keyPrefix, ...options });

  describe('GET /api/jobs › the cache', () => {
    it('MISS then HIT with identical bodies, and the entry has a time to live', async () => {
      const { api } = appWithRealRedis();
      const owner = await makeAccount('contractor');
      await makeJob(owner.profile);

      const first = await api.get('/api/jobs?q=welder');
      const second = await api.get('/api/jobs?q=welder');
      expect(xcache(first)).toBe('MISS');
      expect(xcache(second)).toBe('HIT');
      expect(second.body).toEqual(first.body);

      const [key] = (await keysWithPrefix(redis.client, `${prefix}:jobs:list:`)).slice(0, 1);
      expect(key).toMatch(/^rozgar:test-.+:jobs:list:v\d+:[0-9a-f]{40}$/);
      const ttl = await redis.client.ttl(key);
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(66); // 60 seconds, plus at most 10% jitter
    });

    it('a write moves the version counter, and the old entry is left to expire but is never read again', async () => {
      const { api } = appWithRealRedis();
      const owner = await makeAccount('contractor');
      await makeJob(owner.profile);

      expect(xcache(await api.get('/api/jobs'))).toBe('MISS');
      expect(xcache(await api.get('/api/jobs'))).toBe('HIT');
      const versionBefore = Number((await redis.client.get(`${prefix}:jobs:version`)) ?? 0);

      await authed(api, owner.token).post('/api/jobs').send({ title: 'Another job', description: 'Posted after the cache was warm' }).expect(201);

      expect(Number(await redis.client.get(`${prefix}:jobs:version`))).toBeGreaterThan(versionBefore);
      const after = await api.get('/api/jobs');
      expect(xcache(after)).toBe('MISS');
      expect(after.body.total).toBe(2);
      const oldKeys = (await keysWithPrefix(redis.client, `${prefix}:jobs:list:v${versionBefore}:`)).length;
      expect(oldKeys).toBeGreaterThan(0); // not deleted: invalidation never scans or deletes, it just moves on
    });

    it('every key the app wrote is under the test namespace, and it began with rozgar:', async () => {
      const { api } = appWithRealRedis();
      await api.get('/api/jobs');
      await api.get('/api/jobs?q=x');
      const keys = await keysWithPrefix(redis.client, 'rozgar:test-');
      const ours = keys.filter((key) => key.startsWith(prefix));
      expect(ours.length).toBeGreaterThan(0);
      expect(ours.every((key) => key.startsWith('rozgar:'))).toBe(true);
    });

    it('a Redis that is disconnected in the middle of the test: the next request is still answered, from the database', async () => {
      const own = await connectForTests(url); // its own connection, so breaking it cannot disturb the other tests
      const { api } = buildTestApp({ redisClient: own.client, cacheOptions: { prefix: `${prefix}:jobs` } });
      const owner = await makeAccount('contractor');
      await makeJob(owner.profile, { title: 'Findable' });

      expect(xcache(await api.get('/api/jobs?q=findable'))).toBe('MISS');
      expect(xcache(await api.get('/api/jobs?q=findable'))).toBe('HIT');

      own.client.destroy(); // the connection drops now
      const after = await api.get('/api/jobs?q=findable');
      expect(after.status).toBe(200);
      expect(xcache(after)).toBe('BYPASS');
      expect(after.body.data.map((job) => job.title)).toEqual(['Findable']);

      // Writes still work while the cache is unreachable.
      await authed(api, owner.token).post('/api/jobs').send({ title: 'Written during the outage', description: 'Still saved' }).expect(201);
    });
  });

  describe('rate limits › counters shared through Redis', () => {
    it('two app instances using the same Redis count together: 2 requests on one and 2 on the other pass 3 in all', async () => {
      const limits = { RATE_LIMIT_API_MAX: '3', RATE_LIMIT_API_WINDOW_SECONDS: '60' };
      const shared = nextCounterPrefix(); // the same namespace for both instances: that is what "shared" means
      const first = appWithRealRedis({ limits, keyPrefix: shared });
      const second = appWithRealRedis({ limits, keyPrefix: shared });

      expect((await first.api.get('/api/health')).status).toBe(200);
      expect((await first.api.get('/api/health')).status).toBe(200);
      expect((await second.api.get('/api/health')).status).toBe(200);
      const limited = await second.api.get('/api/health'); // the 4th request overall, on the other instance
      expect(limited.status).toBe(429);
      expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);

      const counters = await keysWithPrefix(redis.client, `${shared}:api:`);
      expect(counters).toHaveLength(1); // one shared counter, not one per instance
    });

    it('the counter survives an app restart: a new instance sees the count the old one left', async () => {
      const limits = { RATE_LIMIT_REGISTER_MAX: '2', RATE_LIMIT_REGISTER_WINDOW_SECONDS: '60' };
      const { registrationBody } = await import('../helpers/auth.js');
      const shared = nextCounterPrefix();
      const before = appWithRealRedis({ limits, keyPrefix: shared });
      expect((await before.api.post('/api/auth/register').send(registrationBody('laborer'))).status).toBe(201);
      expect((await before.api.post('/api/auth/register').send(registrationBody('laborer'))).status).toBe(201);

      const restarted = appWithRealRedis({ limits, keyPrefix: shared }); // new limiters, same Redis: a restarted process
      expect((await restarted.api.post('/api/auth/register').send(registrationBody('laborer'))).status).toBe(429);
    });
  });
});

describe('the Redis tests refuse anything but a local Redis', () => {
  it('testRedisUrl returns nothing when TEST_REDIS_URL is unset, so the Redis tests are skipped', () => {
    expect(testRedisUrl({})).toBeUndefined();
  });

  it('accepts localhost, 127.0.0.1 and ::1', () => {
    for (const host of ['localhost', '127.0.0.1', '[::1]']) expect(testRedisUrl({ TEST_REDIS_URL: `redis://${host}:6379` })).toContain(host);
  });

  it.each(['redis://redis.example.com:6379', 'redis://10.0.0.5:6379', 'redis://localhost.evil.com:6379', 'http://localhost:6379', 'not a url'])(
    'refuses %s with a clear message',
    (value) => {
      expect(() => testRedisUrl({ TEST_REDIS_URL: value })).toThrow(/Refusing to run the Redis tests/);
    }
  );

  it('only ever cleans up a namespace that starts with rozgar:test-', async () => {
    const neverCalled = { scanIterator: () => ({ [Symbol.asyncIterator]: () => ({ next: async () => ({ done: true }) }) }) };
    await expect(removeKeysWithPrefix(neverCalled, 'rozgar:jobs')).rejects.toThrow(/test prefix/);
    await expect(removeKeysWithPrefix(neverCalled, '')).rejects.toThrow(/test prefix/);
    await expect(removeKeysWithPrefix(neverCalled, newRunPrefix())).resolves.toBeUndefined();
  });
});
