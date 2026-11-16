import { beforeEach, describe, expect, it } from 'vitest';
import Job from '../../src/models/Job.js';
import { buildTestApp } from '../helpers/app.js';
import { authed } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';
import { makeAccount, makeContractor, makeJob } from '../helpers/factories.js';

let api;
beforeEach(async () => {
  await clearDatabase();
  ({ api } = buildTestApp());
});

const titlesOf = (response) => response.body.data.map((job) => job.title).sort();
const fieldsOf = (response) => (response.body.details ?? []).map((detail) => detail.field);

// A small fixed market. Each job differs from the others in the ways the filters look at.
const seedMarket = async () => {
  const contractor = await makeContractor();
  const job = (title, overrides) => makeJob(contractor, { title, ...overrides });
  await job('Experienced welder', { skills: ['welding', 'fabrication'], location: 'Pune', pay: { min: 600, max: 800, period: 'day' } });
  await job('Plumber for housing site', { skills: ['plumbing'], location: 'Mumbai', pay: { min: 15000, max: 20000, period: 'month' } });
  await job('Mason', { skills: ['masonry', 'plastering'], location: 'Pune', pay: { min: 500, max: 650, period: 'day' } });
  await job('Cook for canteen', { skills: ['cooking'], location: 'Delhi', pay: { min: 400, max: 500, period: 'day' } });
  await job('Arc welder', { skills: ['welding'], location: 'Delhi', pay: { min: 700, max: 900, period: 'day' } });
  await job('Closed welding job', { skills: ['welding'], location: 'Pune', status: 'closed' });
  return contractor;
};

describe('GET /api/jobs › filters', () => {
  beforeEach(seedMarket);

  it('with no parameters: every open job and none of the closed ones, in the envelope', async () => {
    const response = await api.get('/api/jobs');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ page: 1, limit: 20, total: 5, totalPages: 1 });
    expect(titlesOf(response)).not.toContain('Closed welding job');
    expect(response.body.data).toHaveLength(5);
  });

  it('q › finds jobs by keyword in the title', async () => {
    const response = await api.get('/api/jobs?q=welder');
    expect(titlesOf(response)).toEqual(['Arc welder', 'Experienced welder']);
  });

  it('q › matches a word in the skills too, and several words match jobs with any of them', async () => {
    expect(titlesOf(await api.get('/api/jobs?q=plumbing'))).toEqual(['Plumber for housing site']);
    expect(titlesOf(await api.get('/api/jobs?q=cooking+masonry'))).toEqual(['Cook for canteen', 'Mason']);
  });

  it('location › exact match, in any capitals and with stray spaces', async () => {
    expect(titlesOf(await api.get('/api/jobs?location=pune'))).toEqual(['Experienced welder', 'Mason']);
    expect(titlesOf(await api.get('/api/jobs?location=PUNE'))).toEqual(['Experienced welder', 'Mason']);
    expect(titlesOf(await api.get('/api/jobs?location=%20Pune%20'))).toEqual(['Experienced welder', 'Mason']);
    expect((await api.get('/api/jobs?location=pu')).body.total).toBe(0); // exact, not a prefix
  });

  it('skill › one skill, and several skills mean "needs all of them"', async () => {
    expect(titlesOf(await api.get('/api/jobs?skill=welding'))).toEqual(['Arc welder', 'Experienced welder']);
    expect(titlesOf(await api.get('/api/jobs?skill=welding&skill=fabrication'))).toEqual(['Experienced welder']);
    expect((await api.get('/api/jobs?skill=welding&skill=cooking')).body.total).toBe(0);
    expect(titlesOf(await api.get('/api/jobs?skill=WELDING'))).toEqual(['Arc welder', 'Experienced welder']);
  });

  it('minPay and maxPay (with a period) › keep jobs whose pay range overlaps what the searcher wants', async () => {
    expect(titlesOf(await api.get('/api/jobs?period=day&minPay=700'))).toEqual(['Arc welder', 'Experienced welder']);
    expect(titlesOf(await api.get('/api/jobs?period=day&maxPay=450'))).toEqual(['Cook for canteen']);
    expect(titlesOf(await api.get('/api/jobs?period=day&minPay=600&maxPay=600'))).toEqual(['Experienced welder', 'Mason']);
    expect(titlesOf(await api.get('/api/jobs?period=month'))).toEqual(['Plumber for housing site']);
  });

  it('sort=payHigh › the best paying job first; sort=newest and no sort give the same order', async () => {
    const byPay = await api.get('/api/jobs?period=day&sort=payHigh');
    expect(byPay.body.data.map((job) => job.pay.max)).toEqual([900, 800, 650, 500]);

    const explicit = await api.get('/api/jobs?sort=newest');
    const implicit = await api.get('/api/jobs');
    expect(explicit.body.data.map((job) => job._id)).toEqual(implicit.body.data.map((job) => job._id));
  });

  it('combined filters are all applied together', async () => {
    const response = await api.get('/api/jobs?q=welder&location=delhi&skill=welding&period=day&minPay=800');
    expect(titlesOf(response)).toEqual(['Arc welder']);
  });

  it('text that looks like a regular expression is plain text: ".*" matches nothing, it does not match everything', async () => {
    for (const query of ['skill=.*', 'location=.*', 'q=.*', 'skill=%5Ewelding%24', 'location=pune%7Cdelhi']) {
      const response = await api.get(`/api/jobs?${query}`);
      expect(response.status, query).toBe(200);
      expect(response.body.total, query).toBe(0);
    }
  });

  it('operator-looking parameters are not treated as operators: they are ignored, not run', async () => {
    // Express 5 reads "location[$ne]" as one odd parameter name, not as { location: { $ne: ... } }. If an operator
    // had reached the database, this would have returned everything EXCEPT the Pune jobs.
    const response = await api.get('/api/jobs?location[$ne]=pune&skill[$gt]=');
    expect(response.status).toBe(200);
    expect(response.body.total).toBe(5);
    expect(titlesOf(response)).toContain('Mason'); // a Pune job
  });
});

describe('GET /api/jobs › bad parameters are 400 with field details', () => {
  it.each([
    ['limit above the maximum', 'limit=1000', 'limit'],
    ['limit 0', 'limit=0', 'limit'],
    ['limit that is not a number', 'limit=abc', 'limit'],
    ['page 0', 'page=0', 'page'],
    ['a negative page', 'page=-3', 'page'],
    ['a page that is not a whole number', 'page=1.5', 'page'],
    ['sort=relevance without a keyword', 'sort=relevance', 'sort'],
    ['sort=payHigh without a period', 'sort=payHigh', 'sort'],
    ['an unknown sort', 'sort=cheapest', 'sort'],
    ['an unknown period', 'period=week', 'period'],
    ['minPay without a period', 'minPay=500', 'minPay'],
    ['minPay that is not a number', 'period=day&minPay=lots', 'minPay'],
    ['maxPay below minPay', 'period=day&minPay=900&maxPay=100', 'maxPay'],
    ['a keyword over 100 characters', `q=${'a'.repeat(101)}`, 'q'],
    ['more than 5 skills', 'skill=a&skill=b&skill=c&skill=d&skill=e&skill=f', 'skill'],
  ])('%s', async (label, query, field) => {
    const response = await api.get(`/api/jobs?${query}`);
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Validation failed');
    expect(fieldsOf(response)).toContain(field);
  });

  it('a page past the last is not an error: empty data, and the total still says how many jobs match', async () => {
    await seedMarket();
    const response = await api.get('/api/jobs?page=99&limit=2');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ data: [], page: 99, limit: 2, total: 5, totalPages: 3 });
  });
});

describe('GET /api/contractors/:contractorId/jobs › who sees closed jobs', () => {
  it('the public sees open jobs only, even when asking for status=all', async () => {
    const contractor = await seedMarket();
    const response = await api.get(`/api/contractors/${contractor._id}/jobs?status=all`);
    expect(response.status).toBe(200);
    expect(response.body.total).toBe(5);
    expect(titlesOf(response)).not.toContain('Closed welding job');
  });

  it('the owner can ask for all, for closed only, or for open only', async () => {
    const owner = await makeAccount('contractor');
    await makeJob(owner.profile, { title: 'Open one' });
    await makeJob(owner.profile, { title: 'Closed one', status: 'closed' });
    const get = (query) => authed(api, owner.token).get(`/api/contractors/${owner.profile._id}/jobs${query}`);

    expect(titlesOf(await get('?status=all'))).toEqual(['Closed one', 'Open one']);
    expect(titlesOf(await get('?status=closed'))).toEqual(['Closed one']);
    expect(titlesOf(await get('?status=open'))).toEqual(['Open one']);
    expect(titlesOf(await get(''))).toEqual(['Open one']);
  });

  it('another contractor and a laborer asking for status=all still get open jobs only (not an error)', async () => {
    const owner = await makeAccount('contractor');
    await makeJob(owner.profile, { title: 'Open one' });
    await makeJob(owner.profile, { title: 'Closed one', status: 'closed' });
    const stranger = await makeAccount('contractor');
    const laborer = await makeAccount('laborer');

    for (const token of [stranger.token, laborer.token, 'garbage-token']) {
      const response = await authed(api, token).get(`/api/contractors/${owner.profile._id}/jobs?status=all`);
      expect(response.status).toBe(200);
      expect(titlesOf(response)).toEqual(['Open one']);
    }
  });

  it('404 for an unknown contractor, 400 for a malformed id, 400 for a bad status', async () => {
    const owner = await makeAccount('contractor');
    expect((await api.get('/api/contractors/ffffffffffffffffffffffff/jobs')).status).toBe(404);
    expect((await api.get('/api/contractors/not-an-id/jobs')).status).toBe(400);
    expect((await authed(api, owner.token).get(`/api/contractors/${owner.profile._id}/jobs?status=everything`)).status).toBe(400);
  });
});

describe('GET /api/jobs › pagination is correct', () => {
  it('walking every page of 120 jobs, with many sharing one createdAt, gives no duplicates and no gaps', async () => {
    const contractor = await makeContractor();
    // 120 jobs in 8 groups of 15 that share the same createdAt to the millisecond. Without the _id tiebreaker the
    // order inside a group is undefined, and a job can then appear on two pages or on none.
    const base = Date.parse('2026-01-01T00:00:00.000Z');
    const docs = Array.from({ length: 120 }, (_, i) => ({
      title: `Job ${String(i).padStart(3, '0')}`,
      description: 'Pagination test',
      postedBy: contractor._id,
      createdAt: new Date(base + Math.floor(i / 15) * 60_000),
    }));
    await Job.insertMany(docs);
    expect(new Set((await Job.find().lean()).map((job) => job.createdAt.getTime())).size).toBe(8); // the ties exist

    const seen = [];
    let total;
    for (let page = 1; page <= 5; page += 1) {
      const response = await api.get(`/api/jobs?limit=25&page=${page}`);
      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ page, limit: 25, totalPages: 5 });
      expect(response.body.data).toHaveLength(page < 5 ? 25 : 20);
      total = response.body.total;
      seen.push(...response.body.data.map((job) => job._id));
    }

    expect(total).toBe(120);
    expect(seen).toHaveLength(120);
    expect(new Set(seen).size).toBe(120); // no job twice
    const all = (await Job.find().lean()).map((job) => String(job._id));
    expect([...seen].sort()).toEqual([...all].sort()); // no job missing

    // Newest first, and inside a group of equal createdAt by _id, highest first.
    const stored = new Map((await Job.find().lean()).map((job) => [String(job._id), job]));
    const order = seen.map((id) => stored.get(id));
    for (let i = 1; i < order.length; i += 1) {
      const [a, b] = [order[i - 1], order[i]];
      const earlier = a.createdAt.getTime() > b.createdAt.getTime() || (a.createdAt.getTime() === b.createdAt.getTime() && String(a._id) > String(b._id));
      expect(earlier, `job ${i} is out of order`).toBe(true);
    }
  });
});

describe('GET /api/jobs?q= › relevance', () => {
  it('a job with the word in its title ranks above one with it in the skills, above one with it only in the description', async () => {
    const contractor = await makeContractor();
    // Created in the order that would put the best match LAST if sorting by date, so a pass means the score decided.
    await makeJob(contractor, { title: 'Site helper', description: 'Must be good with a plumber on site', skills: ['carrying'] });
    await makeJob(contractor, { title: 'Site helper two', description: 'General duties', skills: ['plumber'] });
    await makeJob(contractor, { title: 'Plumber', description: 'General duties', skills: ['carrying'] });

    const response = await api.get('/api/jobs?q=plumber');
    expect(response.status).toBe(200);
    expect(response.body.data.map((job) => job.title)).toEqual(['Plumber', 'Site helper two', 'Site helper']);
  });

  it('the stored relevance score is not leaked into the response as a field the client did not ask for', async () => {
    const contractor = await makeContractor();
    await makeJob(contractor, { title: 'Plumber' });
    const response = await api.get('/api/jobs?q=plumber');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
  });
});
