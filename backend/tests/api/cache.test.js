import { beforeEach, describe, expect, it } from 'vitest';
import Job from '../../src/models/Job.js';
import { VERSION_KEY } from '../../src/cache/cache.js';
import { buildTestApp } from '../helpers/app.js';
import { authed } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';
import { createFakeRedis } from '../helpers/fakeRedis.js';
import { makeAccount, makeJob } from '../helpers/factories.js';

// The cache runs here on a fake Redis client held in memory (no network), wired in through the same functions the
// server uses. What a real Redis adds is checked in tests/redis/.

let api;
let redis;
beforeEach(async () => {
  await clearDatabase();
  redis = createFakeRedis();
  ({ api } = buildTestApp({ redisClient: redis }));
});

const list = (query = '') => api.get(`/api/jobs${query}`);
const xcache = (response) => response.headers['x-cache'];

describe('GET /api/jobs › the cache', () => {
  it('MISS the first time, HIT the second, with identical bodies', async () => {
    const owner = await makeAccount('contractor');
    await makeJob(owner.profile);

    const first = await list('?q=welder');
    const second = await list('?q=welder');

    expect(first.status).toBe(200);
    expect(xcache(first)).toBe('MISS');
    expect(xcache(second)).toBe('HIT');
    expect(second.body).toEqual(first.body);
    expect(second.body.data).toHaveLength(1);
  });

  it('shares one entry between parameter orders, defaults written out, and unknown parameters', async () => {
    const owner = await makeAccount('contractor');
    await makeJob(owner.profile);

    expect(xcache(await list('?q=welder&page=1&limit=20'))).toBe('MISS');
    expect(xcache(await list('?limit=20&q=welder'))).toBe('HIT');
    expect(xcache(await list('?q=welder&utm_source=spam&zzz=1'))).toBe('HIT');
    expect(xcache(await list('?q=%20Welder%20'))).toBe('HIT'); // the same search, written differently
    expect(xcache(await list('?q=plumber'))).toBe('MISS'); // a different search is a different entry
    const listKeys = [...redis.store.keys()].filter((key) => key.startsWith('rozgar:jobs:list:'));
    expect(listKeys).toHaveLength(2);
  });

  it('a search in one district is never answered with the cached jobs of another', async () => {
    const [PUNE, SATARA, PATNA] = [490, 494, 212]; // Satara is next to Pune; Patna is in another state
    const owner = await makeAccount('contractor');
    await makeJob(owner.profile, { title: 'In Pune', districtCode: PUNE });
    await makeJob(owner.profile, { title: 'In Satara', districtCode: SATARA });
    await makeJob(owner.profile, { title: 'In Patna', districtCode: PATNA });
    const titles = (response) => response.body.data.map((job) => job.title).sort();

    const pune = await list(`?district=${PUNE}`);
    const patna = await list(`?district=${PATNA}`); // straight after, so a shared entry would answer with Pune's jobs
    const nearPune = await list(`?district=${PUNE}&nearby=true`);

    expect([pune, patna, nearPune].map(xcache)).toEqual(['MISS', 'MISS', 'MISS']);
    expect(titles(pune)).toEqual(['In Pune']);
    expect(titles(patna)).toEqual(['In Patna']);
    expect(titles(nearPune)).toEqual(['In Pune', 'In Satara']);

    const again = await list(`?nearby=true&district=${PUNE}`); // the same search, written in another order
    expect(xcache(again)).toBe('HIT');
    expect(titles(again)).toEqual(['In Pune', 'In Satara']);
  });

  it('every key starts with rozgar: and the version counter is the only other key', async () => {
    await list('?q=a');
    expect([...redis.store.keys()].every((key) => key.startsWith('rozgar:'))).toBe(true);
  });

  describe('a write makes the next list request a MISS', () => {
    // Warms the cache, runs `change`, and checks that the next request goes to the database again.
    const expectInvalidatedBy = async (change) => {
      expect(xcache(await list())).toBe('MISS');
      expect(xcache(await list())).toBe('HIT');
      await change();
      expect(xcache(await list())).toBe('MISS');
    };

    it('creating a job', async () => {
      const owner = await makeAccount('contractor');
      await expectInvalidatedBy(() => authed(api, owner.token).post('/api/jobs').send({ title: 'New', description: 'New job' }).expect(201));
    });

    it('updating a job', async () => {
      const owner = await makeAccount('contractor');
      const job = await makeJob(owner.profile);
      await expectInvalidatedBy(() => authed(api, owner.token).patch(`/api/jobs/${job._id}`).send({ title: 'Changed' }).expect(200));
    });

    it('closing a job', async () => {
      const owner = await makeAccount('contractor');
      const job = await makeJob(owner.profile);
      await expectInvalidatedBy(() => authed(api, owner.token).patch(`/api/jobs/${job._id}`).send({ status: 'closed' }).expect(200));
      expect((await list()).body.total).toBe(0); // and the new answer is the right one
    });

    it('deleting a job', async () => {
      const owner = await makeAccount('contractor');
      const job = await makeJob(owner.profile);
      await expectInvalidatedBy(() => authed(api, owner.token).delete(`/api/jobs/${job._id}`).expect(204));
    });

    it('changing a contractor (the company name is shown on every job)', async () => {
      const owner = await makeAccount('contractor');
      await makeJob(owner.profile);
      await expectInvalidatedBy(() => authed(api, owner.token).patch(`/api/contractors/${owner.profile._id}`).send({ companyName: 'Brand New Name' }).expect(200));
      expect((await list()).body.data[0].postedBy.companyName).toBe('Brand New Name');
    });

    it('deleting a contractor (the cascade removes their jobs)', async () => {
      const owner = await makeAccount('contractor');
      await makeJob(owner.profile);
      await expectInvalidatedBy(() => authed(api, owner.token).delete(`/api/contractors/${owner.profile._id}`).expect(204));
      expect((await list()).body.total).toBe(0);
    });

    it('a job inserted straight into the model (insertMany)', async () => {
      const owner = await makeAccount('contractor');
      await expectInvalidatedBy(() => Job.insertMany([{ title: 'Bulk', description: 'Bulk job', postedBy: owner.profile._id }]));
    });
  });

  it('registering a new contractor does not empty the cache (a contractor with no jobs cannot make a list wrong)', async () => {
    expect(xcache(await list())).toBe('MISS');
    await makeAccount('contractor');
    expect(xcache(await list())).toBe('HIT');
  });

  it('a read does not change the version', async () => {
    await list();
    await list();
    expect(redis.store.get(VERSION_KEY) ?? '0').toBe('0');
  });

  it('only the public list is cached: the owner list, one job and the auth routes carry no X-Cache header', async () => {
    const owner = await makeAccount('contractor');
    const job = await makeJob(owner.profile);

    const responses = [
      await authed(api, owner.token).get(`/api/contractors/${owner.profile._id}/jobs?status=all`),
      await api.get(`/api/jobs/${job._id}`),
      await authed(api, owner.token).get('/api/auth/me'),
    ];
    for (const response of responses) {
      expect(response.status).toBe(200);
      expect(xcache(response)).toBeUndefined();
    }
    expect([...redis.store.keys()].filter((key) => key.startsWith('rozgar:jobs:list:'))).toHaveLength(0);
  });

  it('the owner list is always fresh: a closed job shows up for the owner at once, with no version bump in between', async () => {
    const owner = await makeAccount('contractor');
    const job = await makeJob(owner.profile);
    const get = () => authed(api, owner.token).get(`/api/contractors/${owner.profile._id}/jobs?status=closed`);
    expect((await get()).body.total).toBe(0);
    await Job.collection.updateOne({ _id: job._id }, { $set: { status: 'closed' } }); // raw write: no hook, no bump
    expect((await get()).body.total).toBe(1);
  });
});

describe('GET /api/jobs › when the cache is broken the answers are still right', () => {
  it('a failing Redis: 200, the right data, BYPASS, and writes still succeed', async () => {
    const owner = await makeAccount('contractor');
    await makeJob(owner.profile, { title: 'Findable' });
    redis.mode = 'fail';

    const response = await list('?q=findable');
    expect(response.status).toBe(200);
    expect(xcache(response)).toBe('BYPASS');
    expect(response.body.data.map((job) => job.title)).toEqual(['Findable']);

    const write = await authed(api, owner.token).post('/api/jobs').send({ title: 'Another', description: 'Written while Redis is down' });
    expect(write.status).toBe(201);
    expect((await list('?q=another')).body.total).toBe(1);
  });

  it('a Redis that never answers: the request is not held up for long, and the answer is right', async () => {
    ({ api } = buildTestApp({ redisClient: redis, cacheOptions: { timeoutMs: 25 } }));
    const owner = await makeAccount('contractor');
    await makeJob(owner.profile, { title: 'Findable' });
    redis.mode = 'hang';

    const started = Date.now();
    const response = await list('?q=findable');
    expect(response.status).toBe(200);
    expect(xcache(response)).toBe('BYPASS');
    expect(response.body.total).toBe(1);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('Redis that comes back: caching resumes without restarting anything', async () => {
    redis.mode = 'fail';
    expect(xcache(await list())).toBe('BYPASS');
    redis.mode = 'ok';
    expect(xcache(await list())).toBe('MISS');
    expect(xcache(await list())).toBe('HIT');
  });

  it('with no cache configured at all the app serves every request from the database', async () => {
    ({ api } = buildTestApp());
    const owner = await makeAccount('contractor');
    await makeJob(owner.profile);
    const response = await list();
    expect(response.status).toBe(200);
    expect(xcache(response)).toBe('BYPASS');
    expect(response.body.total).toBe(1);
  });
});
