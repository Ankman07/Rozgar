import { beforeEach, describe, expect, it } from 'vitest';
import Application from '../../src/models/Application.js';
import Contractor from '../../src/models/Contractor.js';
import Job from '../../src/models/Job.js';
import Laborer from '../../src/models/Laborer.js';
import { buildTestApp } from '../helpers/app.js';
import { authed } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';
import { buildWorld } from '../helpers/world.js';

let api;
beforeEach(async () => {
  await clearDatabase();
  ({ api } = buildTestApp());
});

const STRANGER = 'ffffffffffffffffffffffff'; // a valid id that belongs to nobody

describe('identity comes from the token, never from the body', () => {
  it('POST /api/jobs/:jobId/applications › the application belongs to the caller, whatever laborer id the body names', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.laborerY.token).post(`/api/jobs/${w.job._id}/applications`).send({ laborer: String(w.laborerX.profile._id), message: 'mine' });

    expect(response.status).toBe(201);
    const stored = await Application.findById(response.body._id);
    expect(String(stored.laborer)).toBe(String(w.laborerY.profile._id));
    expect(await Application.countDocuments({ laborer: w.laborerY.profile._id })).toBe(1);
  });

  it('POST /api/jobs › the job is posted by the caller, whatever postedBy the body names', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorB.token)
      .post('/api/jobs')
      .send({ title: 'Painter needed', description: 'Interior painting', postedBy: String(w.contractorA.profile._id) });

    expect(response.status).toBe(201);
    expect((await Job.findById(response.body._id)).postedBy.toString()).toBe(String(w.contractorB.profile._id));
  });

  it('POST /api/jobs › a client cannot choose the status or the id of a new job', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token)
      .post('/api/jobs')
      .send({ title: 'Painter needed', description: 'Interior painting', status: 'closed', _id: STRANGER });

    expect(response.status).toBe(201);
    expect(response.body.status).toBe('open');
    expect(response.body._id).not.toBe(STRANGER);
  });
});

describe('mass assignment: only allowed fields change', () => {
  it('PATCH /api/jobs/:id › changes the allowed fields and ignores postedBy, _id, createdAt and unknown fields', async () => {
    const w = await buildWorld();
    const before = await Job.findById(w.job._id).lean();
    const response = await authed(api, w.contractorA.token)
      .patch(`/api/jobs/${w.job._id}`)
      .send({
        title: 'Renamed job',
        status: 'closed', // allowed: the owner may close a job
        postedBy: String(w.contractorB.profile._id),
        _id: STRANGER,
        createdAt: '2000-01-01T00:00:00.000Z',
        locationKey: 'hacked',
        isFeatured: true,
      });

    expect(response.status).toBe(200);
    const after = await Job.findById(w.job._id).lean();
    expect(after.title).toBe('Renamed job');
    expect(after.status).toBe('closed');
    expect(String(after.postedBy)).toBe(String(before.postedBy));
    expect(String(after._id)).toBe(String(before._id));
    expect(after.createdAt.toISOString()).toBe(before.createdAt.toISOString());
    expect(after.locationKey).toBe(before.locationKey);
    expect(after).not.toHaveProperty('isFeatured');
  });

  it('PATCH /api/jobs/:id › a __proto__ key in the body does not pollute Object.prototype', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token)
      .patch(`/api/jobs/${w.job._id}`)
      .set('Content-Type', 'application/json')
      .send('{"__proto__":{"polluted":true},"constructor":{"prototype":{"polluted":true}},"title":"Still fine"}');

    expect(response.status).toBe(200);
    expect(response.body.title).toBe('Still fine');
    expect({}.polluted).toBeUndefined();
    expect(Object.prototype.polluted).toBeUndefined();
  });

  it('PATCH /api/jobs/:id › an update made only of unknown fields is a 400, not a silent success', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token).patch(`/api/jobs/${w.job._id}`).send({ postedBy: String(w.contractorB.profile._id) });
    expect(response.status).toBe(400);
    expect(String((await Job.findById(w.job._id)).postedBy)).toBe(String(w.contractorA.profile._id));
  });

  it('PATCH /api/jobs/:id › an operator object cannot be smuggled into a field', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token).patch(`/api/jobs/${w.job._id}`).send({ title: { $ne: null }, location: 'Pune' });
    expect(response.status).toBe(400); // validation wants text here, so the operator never reaches the database
    expect(response.body.details.map((detail) => detail.field)).toContain('title');
    expect((await Job.findById(w.job._id)).title).toBe(w.job.title); // nothing changed, not even the valid field
  });

  it('PATCH /api/applications/:id › only status changes, to accepted or rejected', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token)
      .patch(`/api/applications/${w.application._id}`)
      .send({ status: 'accepted', laborer: String(w.laborerY.profile._id), job: STRANGER, message: 'rewritten' });

    expect(response.status).toBe(200);
    const after = await Application.findById(w.application._id);
    expect(after.status).toBe('accepted');
    expect(String(after.laborer)).toBe(String(w.laborerX.profile._id));
    expect(String(after.job)).toBe(String(w.job._id));
    expect(after.message).toBeUndefined();
  });

  it.each([['pending'], ['hacked'], [''], [null]])('PATCH /api/applications/:id › 400 for status %j, and nothing changes', async (status) => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token).patch(`/api/applications/${w.application._id}`).send({ status });
    expect(response.status).toBe(400);
    expect((await Application.findById(w.application._id)).status).toBe('pending');
  });

  it('PATCH /api/applications/:id › 400 for an empty body', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token).patch(`/api/applications/${w.application._id}`).send({});
    expect(response.status).toBe(400);
  });

  it('PATCH /api/laborers/:id › changes profile fields only: _id, createdAt and a smuggled aadhaarLast4 format are refused or ignored', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.laborerX.token)
      .patch(`/api/laborers/${w.laborerX.profile._id}`)
      .send({ name: 'Renamed', _id: STRANGER, createdAt: '2000-01-01T00:00:00.000Z', role: 'admin' });

    expect(response.status).toBe(200);
    const after = await Laborer.findById(w.laborerX.profile._id).lean();
    expect(after.name).toBe('Renamed');
    expect(String(after._id)).toBe(String(w.laborerX.profile._id));
    expect(after.createdAt.getFullYear()).not.toBe(2000);
    expect(after).not.toHaveProperty('role');
  });

  it('PATCH /api/laborers/:id › a full Aadhaar number is reduced to its last 4 digits', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.laborerX.token).patch(`/api/laborers/${w.laborerX.profile._id}`).send({ aadhaar: '123456789012' });
    expect(response.status).toBe(200);
    const raw = await Laborer.collection.findOne({ _id: w.laborerX.profile._id });
    expect(raw.aadhaarLast4).toBe('9012');
    expect(JSON.stringify(raw)).not.toContain('123456789012');
  });

  it('PATCH /api/contractors/:id › a bad PAN is a 400, a good one is stored', async () => {
    const w = await buildWorld();
    const bad = await authed(api, w.contractorA.token).patch(`/api/contractors/${w.contractorA.profile._id}`).send({ pan: 'nope' });
    expect(bad.status).toBe(400);

    const good = await authed(api, w.contractorA.token).patch(`/api/contractors/${w.contractorA.profile._id}`).send({ pan: 'ZZZZZ9999Z' });
    expect(good.status).toBe(200);
    expect((await Contractor.findById(w.contractorA.profile._id).select('+pan')).pan).toBe('ZZZZZ9999Z');
  });
});
