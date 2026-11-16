import { beforeEach, describe, expect, it } from 'vitest';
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

// Values that exist in the database and must never appear in a response that is not for their owner.
const PAN = 'ABCDE1234F';
const CONTACT = 'private-contact-9876543210';

const leaks = (response, ...needles) => needles.filter((needle) => JSON.stringify(response.body).includes(needle));

describe('sensitive data stays out of the responses', () => {
  it('GET /api/jobs › shows the contractor by company name and place only: no PAN, no contact details', async () => {
    const contractor = await makeAccount('contractor', { profile: { contactDetails: CONTACT } });
    await makeJob(contractor.profile);

    const response = await api.get('/api/jobs');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(Object.keys(response.body.data[0].postedBy).sort()).toEqual(['_id', 'companyName', 'operationalLocation']);
    expect(leaks(response, PAN, CONTACT, 'passwordHash', 'contactDetails', '"pan"')).toEqual([]);
  });

  it('GET /api/jobs/:id › the same: only the public contractor fields', async () => {
    const contractor = await makeAccount('contractor', { profile: { contactDetails: CONTACT } });
    const job = await makeJob(contractor.profile);

    const response = await api.get(`/api/jobs/${job._id}`);
    expect(response.status).toBe(200);
    expect(Object.keys(response.body.postedBy).sort()).toEqual(['_id', 'companyName', 'operationalLocation']);
    expect(leaks(response, PAN, CONTACT)).toEqual([]);
  });

  it('GET /api/contractors/:contractorId/jobs › no private contractor fields, for the public or for the owner', async () => {
    const contractor = await makeAccount('contractor', { profile: { contactDetails: CONTACT } });
    await makeJob(contractor.profile);

    for (const token of [null, contractor.token]) {
      const response = await authed(api, token).get(`/api/contractors/${contractor.profile._id}/jobs?status=all`);
      expect(response.status).toBe(200);
      expect(leaks(response, PAN, CONTACT, 'contactDetails')).toEqual([]);
    }
  });

  it('GET /api/jobs/:jobId/applications › the applicants show name, skills and place only: no contact, age or Aadhaar digits', async () => {
    const w = await buildWorld();
    const laborer = await makeAccount('laborer', { profile: { contact: CONTACT, age: 31, aadhaarLast4: '4321', skills: 'welding' } });
    await makeApplication(laborer.profile, w.job);

    const response = await authed(api, w.contractorA.token).get(`/api/jobs/${w.job._id}/applications`);
    expect(response.status).toBe(200);
    expect(response.body.length).toBeGreaterThanOrEqual(2);
    for (const application of response.body) {
      expect(Object.keys(application.laborer).sort()).toEqual(['_id', 'currentLocation', 'name', ...(application.laborer.skills ? ['skills'] : [])].sort());
    }
    expect(leaks(response, CONTACT, '4321', 'aadhaar', '"age"')).toEqual([]);
  });

  it('GET /api/laborers/:laborerId/applications › each job shows its contractor by company name only', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.laborerX.token).get(`/api/laborers/${w.laborerX.profile._id}/applications`);

    expect(response.status).toBe(200);
    expect(Object.keys(response.body[0].job.postedBy).sort()).toEqual(['_id', 'companyName']);
    expect(leaks(response, PAN, '9876543210', 'contactDetails')).toEqual([]);
  });

  it('GET /api/contractors/:id › even the owner does not get the PAN from this endpoint (only /api/auth/me shows it)', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token).get(`/api/contractors/${w.contractorA.profile._id}`);
    expect(response.status).toBe(200);
    expect(response.body).not.toHaveProperty('pan');
    const me = await authed(api, w.contractorA.token).get('/api/auth/me');
    expect(me.body.profile.pan).toBe(PAN);
  });

  it('GET /api/contractors and /api/laborers (admin) › no PAN, no password hash, no full Aadhaar', async () => {
    const w = await buildWorld();
    for (const path of ['/api/contractors', '/api/laborers']) {
      const response = await authed(api, w.admin.token).get(path);
      expect(response.status).toBe(200);
      expect(leaks(response, PAN, 'passwordHash', '$2a$', '$2b$', '"aadhaar"')).toEqual([]);
    }
  });

  it('GET /api/auth/me › a laborer never gets a PAN, and nobody gets a hash', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.laborerX.token).get('/api/auth/me');
    expect(leaks(response, 'passwordHash', '"pan"')).toEqual([]);
  });

  it('errors never include a stack trace or a database message', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.laborerX.token).get('/api/jobs/not-an-id');
    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).not.toMatch(/stack|at .*\.js|mongoose|MongoServerError/i);
  });
});
