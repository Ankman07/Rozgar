import { beforeEach, describe, expect, it } from 'vitest';
import Contractor from '../../src/models/Contractor.js';
import Job from '../../src/models/Job.js';
import Laborer from '../../src/models/Laborer.js';
import User from '../../src/models/User.js';
import { buildTestApp } from '../helpers/app.js';
import { authed, registerAs, registrationBody } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';
import { makeApplication, makeJob } from '../helpers/factories.js';
import { buildWorld } from '../helpers/world.js';

// A place is stored as an official district code. Pune and Satara are neighbours; Nagpur is in the same state
// but far from both. (The data itself is checked in src/utils/districts.test.js.)
const PUNE = 490;
const SATARA = 494;
const NAGPUR = 484;

let api;
beforeEach(async () => {
  await clearDatabase();
  ({ api } = buildTestApp());
});

const fieldsOf = (response) => (response.body.details ?? []).map((detail) => detail.field);

describe('districtCode is saved through every route that accepts a place', () => {
  it('POST /api/auth/register › for a laborer and for a contractor', async () => {
    const laborer = await registerAs(api, 'laborer', { profile: { districtCode: PUNE } });
    const contractor = await registerAs(api, 'contractor', { profile: { districtCode: NAGPUR } });

    expect(laborer.response.status).toBe(201);
    expect(contractor.response.status).toBe(201);
    expect((await Laborer.findById(laborer.user.profile)).districtCode).toBe(PUNE);
    expect((await Contractor.findById(contractor.user.profile)).districtCode).toBe(NAGPUR);
  });

  it('POST and PATCH /api/jobs', async () => {
    const w = await buildWorld();
    const as = authed(api, w.contractorA.token);
    const created = await as.post('/api/jobs').send({ title: 'Mason', description: 'Brick work', districtCode: PUNE });
    expect(created.status).toBe(201);
    expect(created.body.districtCode).toBe(PUNE);

    const updated = await as.patch(`/api/jobs/${created.body._id}`).send({ districtCode: SATARA });
    expect(updated.status).toBe(200);
    expect((await Job.findById(created.body._id)).districtCode).toBe(SATARA);
  });

  it('PATCH /api/laborers/:id and PATCH /api/contractors/:id', async () => {
    const w = await buildWorld();
    const laborer = await authed(api, w.laborerX.token).patch(`/api/laborers/${w.laborerX.profile._id}`).send({ districtCode: PUNE });
    const contractor = await authed(api, w.contractorA.token).patch(`/api/contractors/${w.contractorA.profile._id}`).send({ districtCode: SATARA });

    expect(laborer.status).toBe(200);
    expect(contractor.status).toBe(200);
    expect((await Laborer.findById(w.laborerX.profile._id)).districtCode).toBe(PUNE);
    expect((await Contractor.findById(w.contractorA.profile._id)).districtCode).toBe(SATARA);
  });
});

describe('a districtCode that is not a real district is a 400 that names the field', () => {
  const BAD = [
    ['an unknown code', 999999],
    ['a decimal', 490.5],
    ['text in a JSON body', '490'],
    ['an operator object', { $gt: 0 }],
  ];

  it.each(BAD)('POST /api/auth/register › %s, and nothing is saved', async (label, districtCode) => {
    for (const role of ['laborer', 'contractor']) {
      const response = await api.post('/api/auth/register').send(registrationBody(role, { profile: { districtCode } }));
      expect(response.status, role).toBe(400);
      expect(fieldsOf(response), role).toContain('profile.districtCode');
    }
    expect(await User.countDocuments()).toBe(0);
  });

  it.each(BAD)('jobs and profiles › %s, and nothing changes', async (label, districtCode) => {
    const w = await buildWorld();
    const contractor = authed(api, w.contractorA.token);
    const jobsBefore = await Job.countDocuments();
    const responses = [
      await contractor.post('/api/jobs').send({ title: 'Mason', description: 'Brick work', districtCode }),
      await contractor.patch(`/api/jobs/${w.job._id}`).send({ districtCode }),
      await contractor.patch(`/api/contractors/${w.contractorA.profile._id}`).send({ districtCode }),
      await authed(api, w.laborerX.token).patch(`/api/laborers/${w.laborerX.profile._id}`).send({ districtCode }),
    ];

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect(fieldsOf(response)).toEqual(['districtCode']);
    }
    expect(await Job.countDocuments()).toBe(jobsBefore);
    expect((await Job.findById(w.job._id)).districtCode).toBeUndefined();
  });

  it('the model refuses it too, for a write that does not come through the API', async () => {
    const w = await buildWorld();
    await expect(makeJob(w.contractorA.profile, { districtCode: 999999 })).rejects.toThrow(/district/i);
    await expect(Laborer.findByIdAndUpdate(w.laborerX.profile._id, { districtCode: 1.5 }, { runValidators: true })).rejects.toThrow(/district/i);
  });
});

describe('POST /api/auth/register › a laborer needs a place: the district, or the old free text', () => {
  const register = (place) => api.post('/api/auth/register').send(registrationBody('laborer', { profile: { currentLocation: undefined, ...place } }));

  it.each([
    ['only the district (the new form with no area)', { districtCode: PUNE }],
    ['only the text (an old frontend talking to the new API)', { currentLocation: 'Pune' }],
    ['both (the new form with an area)', { districtCode: PUNE, currentLocation: 'Hinjewadi' }],
  ])('201 with %s', async (label, place) => {
    const response = await register(place);
    expect(response.status).toBe(201);
    const { districtCode, currentLocation } = await Laborer.findById(response.body.user.profile).lean();
    expect({ districtCode, currentLocation }).toEqual({ districtCode: undefined, currentLocation: undefined, ...place });
  });

  it.each([
    ['neither', {}],
    ['empty text and no district', { currentLocation: '' }],
    ['spaces and no district', { currentLocation: '   ' }],
  ])('400 with %s, naming the district', async (label, place) => {
    const response = await register(place);
    expect(response.status).toBe(400);
    expect(fieldsOf(response)).toEqual(['profile.districtCode']);
    expect(await Laborer.countDocuments()).toBe(0);
  });

  it('a contractor may still sign up without a place (the server requires it only in a later release)', async () => {
    expect((await api.post('/api/auth/register').send(registrationBody('contractor'))).status).toBe(201);
  });
});

describe('GET /api/jobs › district and nearby', () => {
  const titlesOf = (response) => response.body.data.map((job) => job.title).sort();
  const search = (query) => api.get(`/api/jobs?${query}`);
  const dayPay = (min, max) => ({ min, max, period: 'day' });

  // One job each way the filters can tell apart. "Old job" has only the free text, like every job posted before.
  const seedPlaces = async () => {
    const contractor = await Contractor.create({ companyName: 'Acme', businessType: 'Construction', contactDetails: 'x' });
    const job = (title, overrides) => makeJob(contractor, { title, ...overrides });
    await job('Pune welder', { districtCode: PUNE, skills: ['welding'], pay: dayPay(500, 700) });
    await job('Pune cook', { districtCode: PUNE, skills: ['cooking'], pay: dayPay(300, 400) });
    await job('Satara welder', { districtCode: SATARA, skills: ['welding'], pay: dayPay(800, 900) });
    await job('Nagpur welder', { districtCode: NAGPUR, skills: ['welding'], pay: dayPay(800, 900) });
    await job('Closed Pune welder', { districtCode: PUNE, skills: ['welding'], status: 'closed' });
    await job('Closed Satara welder', { districtCode: SATARA, skills: ['welding'], status: 'closed' });
    await job('Old job', { location: 'Pune' });
    return contractor;
  };

  it('district alone: that district only, without closed jobs and without jobs that have no district', async () => {
    await seedPlaces();
    const response = await search(`district=${PUNE}`);
    expect(response.status).toBe(200);
    expect(titlesOf(response)).toEqual(['Pune cook', 'Pune welder']);
    expect(response.body.total).toBe(2); // the count uses the same filter
  });

  it('nearby=true: adds the neighbours (Satara), and not a district further away (Nagpur)', async () => {
    await seedPlaces();
    const response = await search(`district=${PUNE}&nearby=true`);
    expect(titlesOf(response)).toEqual(['Pune cook', 'Pune welder', 'Satara welder']);
    expect(response.body.total).toBe(3);
    // Mutual: from Satara, Pune is nearby.
    expect(titlesOf(await search(`district=${SATARA}&nearby=true`))).toContain('Pune cook');
  });

  it('combines with a keyword, a skill and pay', async () => {
    await seedPlaces();
    const near = `district=${PUNE}&nearby=true`;
    expect(titlesOf(await search(`${near}&q=welder`))).toEqual(['Pune welder', 'Satara welder']);
    expect(titlesOf(await search(`${near}&skill=cooking`))).toEqual(['Pune cook']);
    expect(titlesOf(await search(`${near}&period=day&minPay=750`))).toEqual(['Satara welder']);
    expect(titlesOf(await search(`district=${PUNE}&q=welder&skill=welding&period=day&minPay=600`))).toEqual(['Pune welder']);
    const byPay = await search(`${near}&period=day&sort=payHigh`);
    expect(byPay.body.data.map((job) => job.title)).toEqual(['Satara welder', 'Pune welder', 'Pune cook']);
  });

  it('the old ?location= text still finds jobs, with or without a district on them', async () => {
    await seedPlaces();
    const response = await search('location=pune');
    expect(response.status).toBe(200);
    expect(titlesOf(response)).toContain('Old job');
  });

  it('works on GET /api/contractors/:contractorId/jobs, and still hides closed jobs from the public', async () => {
    const contractor = await seedPlaces();
    await makeJob(await Contractor.create({ companyName: 'Other', businessType: 'x', contactDetails: 'x' }), { title: 'Another company', districtCode: PUNE });
    const response = await api.get(`/api/contractors/${contractor._id}/jobs?district=${PUNE}&nearby=true&status=all`);
    expect(response.status).toBe(200);
    expect(titlesOf(response)).toEqual(['Pune cook', 'Pune welder', 'Satara welder']);
    expect((await api.get(`/api/contractors/${contractor._id}/jobs?nearby=true`)).status).toBe(400);
  });

  it.each([
    ['nearby without a district', 'nearby=true', 'nearby'],
    ['a district that does not exist', 'district=999999', 'district'],
    ['a district that is not a number', 'district=pune', 'district'],
    ['a decimal district', 'district=490.5', 'district'],
    ['a nearby value that is neither true nor false', `district=${PUNE}&nearby=maybe`, 'nearby'],
  ])('400 for %s, naming the field', async (label, query, field) => {
    const response = await search(query);
    expect(response.status).toBe(400);
    expect(fieldsOf(response)).toEqual([field]);
  });

  it('walking every page of a nearby search gives each job once and misses none, newest first', async () => {
    const contractor = await Contractor.create({ companyName: 'Acme', businessType: 'x', contactDetails: 'x' });
    // 60 jobs across three districts, in groups of 6 that share a createdAt. MongoDB has to merge one sorted list
    // per district here, which is a new way for a job to be repeated or lost between two pages.
    const base = Date.parse('2026-01-01T00:00:00.000Z');
    await Job.insertMany(
      Array.from({ length: 60 }, (_, i) => ({
        title: `Job ${i}`,
        description: 'Pagination test',
        postedBy: contractor._id,
        districtCode: [PUNE, SATARA, NAGPUR][i % 3],
        createdAt: new Date(base + Math.floor(i / 6) * 60_000),
      }))
    );

    const seen = [];
    for (let page = 1; page <= 6; page += 1) {
      const response = await search(`district=${PUNE}&nearby=true&limit=7&page=${page}`);
      expect(response.body).toMatchObject({ page, total: 40, totalPages: 6 });
      seen.push(...response.body.data);
    }

    const expected = await Job.find({ districtCode: { $in: [PUNE, SATARA] } }).sort({ createdAt: -1, _id: -1 }).lean();
    expect(seen.map((job) => job._id)).toEqual(expected.map((job) => String(job._id)));
  });
});

describe('the district is shown wherever the place already was', () => {
  it('on a job, on its contractor, on an applicant, and on the job inside an application', async () => {
    const w = await buildWorld();
    await Contractor.updateOne({ _id: w.contractorA.profile._id }, { districtCode: NAGPUR });
    await Laborer.updateOne({ _id: w.laborerY.profile._id }, { districtCode: SATARA });
    const job = await makeJob(w.contractorA.profile, { title: 'In Pune', districtCode: PUNE });
    await makeApplication(w.laborerY.profile, job);

    const listed = (await api.get('/api/jobs')).body.data.find((item) => item.title === 'In Pune');
    expect(listed.districtCode).toBe(PUNE);
    expect(listed.postedBy.districtCode).toBe(NAGPUR);

    const applicants = await authed(api, w.contractorA.token).get(`/api/jobs/${job._id}/applications`);
    expect(applicants.body[0].laborer.districtCode).toBe(SATARA);

    const mine = await authed(api, w.laborerY.token).get(`/api/laborers/${w.laborerY.profile._id}/applications`);
    expect(mine.body[0].job.districtCode).toBe(PUNE);
  });
});
