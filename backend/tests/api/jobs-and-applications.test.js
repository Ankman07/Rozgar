import { beforeEach, describe, expect, it } from 'vitest';
import Application from '../../src/models/Application.js';
import Contractor from '../../src/models/Contractor.js';
import Job from '../../src/models/Job.js';
import Laborer from '../../src/models/Laborer.js';
import User from '../../src/models/User.js';
import { buildTestApp } from '../helpers/app.js';
import { authed } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';
import { makeAccount, makeApplication, makeJob } from '../helpers/factories.js';
import { buildWorld } from '../helpers/world.js';

let api;
beforeEach(async () => {
  await clearDatabase();
  ({ api } = buildTestApp());
});

const UNKNOWN_ID = 'ffffffffffffffffffffffff'; // a valid id nothing has
const fieldsOf = (response) => (response.body.details ?? []).map((detail) => detail.field);
const goodJob = { title: 'Mason wanted', description: 'Brick work', skills: ['Masonry', ' masonry ', 'PLASTERING'], pay: { min: 400, max: 600, period: 'day' }, location: ' Delhi ' };

describe('jobs', () => {
  it('POST /api/jobs › 201: skills are lowercased and de-duplicated, the location key is set, the owner is the caller', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token).post('/api/jobs').send(goodJob);

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ title: 'Mason wanted', skills: ['masonry', 'plastering'], locationKey: 'delhi', status: 'open', pay: goodJob.pay });
    expect(response.body.postedBy).toBe(String(w.contractorA.profile._id));
  });

  it.each([
    ['a missing title', { title: undefined }, 'title'],
    ['an empty description', { description: '  ' }, 'description'],
    ['a pay range where the maximum is below the minimum', { pay: { min: 900, max: 100, period: 'day' } }, 'max'],
    ['pay written as text', { pay: { min: '400', max: '600', period: 'day' } }, 'min'],
    ['an unknown pay period', { pay: { min: 1, max: 2, period: 'week' } }, 'period'],
    ['negative pay', { pay: { min: -5, max: 10, period: 'day' } }, 'min'],
    ['more than 15 skills', { skills: Array.from({ length: 21 }, (_, i) => `skill${i}`) }, 'skills'],
    ['skills that are not a list', { skills: 'welding, masonry' }, 'skills'],
  ])('POST /api/jobs › 400 for %s, naming the field, and nothing is saved', async (label, change, field) => {
    const w = await buildWorld();
    const before = await Job.countDocuments();
    const response = await authed(api, w.contractorA.token).post('/api/jobs').send({ ...goodJob, ...change });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Validation failed');
    expect(fieldsOf(response).some((name) => name.endsWith(field))).toBe(true);
    expect(await Job.countDocuments()).toBe(before);
  });

  it('GET /api/jobs/:id › 200 with the contractor shown, 404 for an unknown id, 400 for a malformed id', async () => {
    const w = await buildWorld();
    const found = await api.get(`/api/jobs/${w.job._id}`);
    expect(found.status).toBe(200);
    expect(found.body.postedBy.companyName).toBe(w.contractorA.profile.companyName);

    expect((await api.get(`/api/jobs/${UNKNOWN_ID}`)).status).toBe(404);
    const bad = await api.get('/api/jobs/not-an-id');
    expect(bad.status).toBe(400);
    expect(bad.body.error).toMatch(/Invalid/);
  });

  it('PATCH /api/jobs/:id › 200: the change is saved, and a new location moves the job in location searches', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token).patch(`/api/jobs/${w.job._id}`).send({ location: 'Mumbai', skills: ['Plumbing'] });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ location: 'Mumbai', locationKey: 'mumbai', skills: ['plumbing'] });
    expect((await api.get('/api/jobs?location=mumbai')).body.total).toBe(1);
    expect((await api.get('/api/jobs?location=pune')).body.total).toBe(0);
  });

  it('PATCH /api/jobs/:id › 400 for an empty body, an unknown status and a bad pay range', async () => {
    const w = await buildWorld();
    const patch = (body) => authed(api, w.contractorA.token).patch(`/api/jobs/${w.job._id}`).send(body);
    expect((await patch({})).status).toBe(400);
    expect((await patch({ status: 'finished' })).status).toBe(400);
    expect((await patch({ pay: { min: 10, max: 1, period: 'day' } })).status).toBe(400);
    expect(await Job.countDocuments({ status: 'open' })).toBe(1);
  });

  it('PATCH and DELETE /api/jobs/:id › 404 for a job that does not exist (the caller owns nothing there)', async () => {
    const w = await buildWorld();
    expect((await authed(api, w.contractorA.token).patch(`/api/jobs/${UNKNOWN_ID}`).send({ title: 'x' })).status).toBe(404);
    expect((await authed(api, w.contractorA.token).delete(`/api/jobs/${UNKNOWN_ID}`)).status).toBe(404);
  });

  it('DELETE /api/jobs/:id › 204 with no body, and the job is gone', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token).delete(`/api/jobs/${w.job._id}`);
    expect(response.status).toBe(204);
    expect(response.text).toBe('');
    expect(await Job.countDocuments()).toBe(0);
    expect((await api.get(`/api/jobs/${w.job._id}`)).status).toBe(404);
  });
});

describe('applications', () => {
  it('POST /api/jobs/:jobId/applications › 201 with the pending application', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.laborerY.token).post(`/api/jobs/${w.job._id}/applications`).send({ message: 'I have 5 years of experience' });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({ status: 'pending', message: 'I have 5 years of experience', job: String(w.job._id), laborer: String(w.laborerY.profile._id) });
  });

  it('POST /api/jobs/:jobId/applications › 409 for a second application by the same laborer, and still one in the database', async () => {
    const w = await buildWorld(); // laborer X has already applied
    const response = await authed(api, w.laborerX.token).post(`/api/jobs/${w.job._id}/applications`).send({});
    expect(response.status).toBe(409);
    expect(await Application.countDocuments({ laborer: w.laborerX.profile._id, job: w.job._id })).toBe(1);
  });

  it('POST /api/jobs/:jobId/applications › two applications at the same moment: one 201 and one 409 (the unique index decides)', async () => {
    const w = await buildWorld();
    const apply = () => authed(api, w.laborerY.token).post(`/api/jobs/${w.job._id}/applications`).send({});
    const [a, b] = await Promise.all([apply(), apply()]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await Application.countDocuments({ laborer: w.laborerY.profile._id })).toBe(1);
  });

  it('POST /api/jobs/:jobId/applications › 400 for a closed job, 404 for an unknown job, 400 for a malformed id', async () => {
    const w = await buildWorld();
    await Job.updateOne({ _id: w.job._id }, { status: 'closed' });
    const closed = await authed(api, w.laborerY.token).post(`/api/jobs/${w.job._id}/applications`).send({});
    expect(closed.status).toBe(400);
    expect(closed.body.error).toMatch(/closed/);

    expect((await authed(api, w.laborerY.token).post(`/api/jobs/${UNKNOWN_ID}/applications`).send({})).status).toBe(404);
    expect((await authed(api, w.laborerY.token).post('/api/jobs/not-an-id/applications').send({})).status).toBe(400);
  });

  it('POST /api/jobs/:jobId/applications › 400 when the message is over 500 characters', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.laborerY.token).post(`/api/jobs/${w.job._id}/applications`).send({ message: 'x'.repeat(501) });
    expect(response.status).toBe(400);
  });

  it('GET /api/jobs/:jobId/applications › the owner sees the applicants, newest first; 404 for an unknown job', async () => {
    const w = await buildWorld();
    // Two applications created a few milliseconds apart can get the SAME createdAt, and the list has no tiebreaker,
    // so "newest first" would be a coin toss and this test would fail now and then. An explicit later time removes the tie.
    await makeApplication(w.laborerY.profile, w.job, { createdAt: new Date(Date.now() + 60_000) });
    const response = await authed(api, w.contractorA.token).get(`/api/jobs/${w.job._id}/applications`);

    expect(response.status).toBe(200);
    expect(response.body.map((application) => application.laborer.name)).toEqual([w.laborerY.profile.name, w.laborerX.profile.name]);
    expect((await authed(api, w.admin.token).get(`/api/jobs/${UNKNOWN_ID}/applications`)).status).toBe(404);
  });

  it('GET /api/laborers/:laborerId/applications › a laborer sees only their own applications; 404 for an unknown laborer (admin)', async () => {
    const w = await buildWorld();
    const otherJob = await makeJob(w.contractorB.profile);
    await makeApplication(w.laborerY.profile, otherJob);

    const response = await authed(api, w.laborerX.token).get(`/api/laborers/${w.laborerX.profile._id}/applications`);
    expect(response.status).toBe(200);
    expect(response.body).toHaveLength(1);
    expect(response.body[0].job._id).toBe(String(w.job._id));

    expect((await authed(api, w.laborerX.token).get(`/api/laborers/${w.laborerY.profile._id}/applications`)).status).toBe(403);
    expect((await authed(api, w.admin.token).get(`/api/laborers/${UNKNOWN_ID}/applications`)).status).toBe(404);
  });

  it('PATCH /api/applications/:id › the job owner can accept and then reject', async () => {
    const w = await buildWorld();
    const patch = (status) => authed(api, w.contractorA.token).patch(`/api/applications/${w.application._id}`).send({ status });
    expect((await patch('accepted')).body.status).toBe('accepted');
    expect((await patch('rejected')).body.status).toBe('rejected');
    expect((await Application.findById(w.application._id)).status).toBe('rejected');
  });

  it('PATCH and DELETE /api/applications/:id › 404 for an unknown application, 400 for a malformed id', async () => {
    const w = await buildWorld();
    expect((await authed(api, w.contractorA.token).patch(`/api/applications/${UNKNOWN_ID}`).send({ status: 'accepted' })).status).toBe(404);
    expect((await authed(api, w.laborerX.token).delete(`/api/applications/${UNKNOWN_ID}`)).status).toBe(404);
    expect((await authed(api, w.contractorA.token).patch('/api/applications/not-an-id').send({ status: 'accepted' })).status).toBe(400);
  });

  it('DELETE /api/applications/:id › the laborer can withdraw, and can then apply again', async () => {
    const w = await buildWorld();
    const withdraw = await authed(api, w.laborerX.token).delete(`/api/applications/${w.application._id}`);
    expect(withdraw.status).toBe(204);
    expect(await Application.countDocuments()).toBe(0);

    const again = await authed(api, w.laborerX.token).post(`/api/jobs/${w.job._id}/applications`).send({});
    expect(again.status).toBe(201);
  });
});

describe('cascades: deleting a record removes what depended on it', () => {
  it('DELETE /api/jobs/:id › removes the job\'s applications and leaves other jobs\' alone', async () => {
    const w = await buildWorld();
    const otherJob = await makeJob(w.contractorA.profile);
    await makeApplication(w.laborerX.profile, otherJob);

    await authed(api, w.contractorA.token).delete(`/api/jobs/${w.job._id}`);

    expect(await Application.countDocuments({ job: w.job._id })).toBe(0);
    expect(await Application.countDocuments({ job: otherJob._id })).toBe(1);
  });

  it('DELETE /api/contractors/:id › removes the contractor, their login, their jobs and the applications to those jobs', async () => {
    const w = await buildWorld();
    const otherContractorsJob = await makeJob(w.contractorB.profile);
    await makeApplication(w.laborerX.profile, otherContractorsJob);

    const response = await authed(api, w.contractorA.token).delete(`/api/contractors/${w.contractorA.profile._id}`);

    expect(response.status).toBe(204);
    expect(await Contractor.countDocuments({ _id: w.contractorA.profile._id })).toBe(0);
    expect(await User.countDocuments({ _id: w.contractorA.user._id })).toBe(0);
    expect(await Job.countDocuments({ postedBy: w.contractorA.profile._id })).toBe(0);
    expect(await Application.countDocuments({ job: w.job._id })).toBe(0);
    // Other people's data is untouched.
    expect(await Job.countDocuments({ _id: otherContractorsJob._id })).toBe(1);
    expect(await Application.countDocuments({ job: otherContractorsJob._id })).toBe(1);
    expect(await Laborer.countDocuments()).toBe(2);
  });

  it('DELETE /api/contractors/:id › the deleted contractor\'s token stops working at once', async () => {
    const w = await buildWorld();
    await authed(api, w.contractorA.token).delete(`/api/contractors/${w.contractorA.profile._id}`);
    expect((await authed(api, w.contractorA.token).get('/api/auth/me')).status).toBe(401);
  });

  it('DELETE /api/laborers/:id › removes the laborer and their login', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.laborerX.token).delete(`/api/laborers/${w.laborerX.profile._id}`);

    expect(response.status).toBe(204);
    expect(await Laborer.countDocuments({ _id: w.laborerX.profile._id })).toBe(0);
    expect(await User.countDocuments({ _id: w.laborerX.user._id })).toBe(0);
    expect(await makeAccount('laborer')).toBeTruthy(); // the collection still works for others
  });
});
