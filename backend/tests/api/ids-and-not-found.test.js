import { beforeEach, describe, expect, it } from 'vitest';
import Laborer from '../../src/models/Laborer.js';
import { buildTestApp } from '../helpers/app.js';
import { authed } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';
import { buildWorld } from '../helpers/world.js';

// What happens when the id in the URL is not an id at all (400), or is a valid id that nothing has (404).
// These are the cases the authorization table does not reach, because they need an id that is wrong on purpose.

let api;
beforeEach(async () => {
  await clearDatabase();
  ({ api } = buildTestApp());
});

const UNKNOWN_ID = 'ffffffffffffffffffffffff'; // a valid id nothing has
const NOT_AN_ID = 'not-an-id';

describe('a malformed id is a 400 with a message, never a 500', () => {
  // The profile routes treat the id in the URL as "who owns this", so only an admin gets past the owner check and
  // reaches the lookup that rejects the id. Everyone else is refused first (403), which is also right.
  it.each([
    ['GET', '/api/laborers'],
    ['DELETE', '/api/laborers'],
    ['GET', '/api/contractors'],
    ['DELETE', '/api/contractors'],
  ])('%s %s/:id › 400 for an admin', async (method, base) => {
    const w = await buildWorld();
    const response = await authed(api, w.admin.token)[method.toLowerCase()](`${base}/${NOT_AN_ID}`);
    expect(response.status).toBe(400);
    expect(response.body.error).toMatch(/Invalid/);
  });

  it('the 400 names the field but never repeats what the caller sent', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.admin.token).get(`/api/laborers/${NOT_AN_ID}`);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'Invalid _id' });
    expect(JSON.stringify(response.body)).not.toContain(NOT_AN_ID);
  });

  it('DELETE /api/jobs/:id › 400 for the contractor', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token).delete(`/api/jobs/${NOT_AN_ID}`);
    expect(response.status).toBe(400);
  });

  it('GET /api/jobs/:jobId/applications › 400 for the contractor', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.contractorA.token).get(`/api/jobs/${NOT_AN_ID}/applications`);
    expect(response.status).toBe(400);
  });

  it('GET /api/laborers/:laborerId/applications › 400 for an admin', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.admin.token).get(`/api/laborers/${NOT_AN_ID}/applications`);
    expect(response.status).toBe(400);
  });

  it('DELETE /api/applications/:id › 400 for the laborer', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.laborerX.token).delete(`/api/applications/${NOT_AN_ID}`);
    expect(response.status).toBe(400);
  });

  it('the 400 does not reveal anything about the database', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.admin.token).get(`/api/laborers/${NOT_AN_ID}`);
    expect(JSON.stringify(response.body)).not.toMatch(/ObjectId|mongoose|Cast to|stack/i);
  });
});

describe('a valid id that nothing has is a 404', () => {
  it.each([
    ['GET', '/api/laborers'],
    ['DELETE', '/api/laborers'],
    ['GET', '/api/contractors'],
    ['DELETE', '/api/contractors'],
  ])('%s %s/:id › 404 for an admin', async (method, base) => {
    const w = await buildWorld();
    const response = await authed(api, w.admin.token)[method.toLowerCase()](`${base}/${UNKNOWN_ID}`);
    expect(response.status).toBe(404);
    expect(response.body.error).toMatch(/not found/i);
  });

  it('an owner asking for a profile id that is not theirs gets 403, not a hint whether it exists', async () => {
    const w = await buildWorld();
    const existing = await authed(api, w.laborerY.token).get(`/api/laborers/${w.laborerX.profile._id}`);
    const missing = await authed(api, w.laborerY.token).get(`/api/laborers/${UNKNOWN_ID}`);
    expect(existing.status).toBe(403);
    expect(missing.status).toBe(403);
    expect(missing.body).toEqual(existing.body);
  });
});

describe('PATCH /api/laborers/:id › input checks', () => {
  it('400 for a value that breaks a rule (age under 18), and nothing changes', async () => {
    const w = await buildWorld();
    const before = await Laborer.findById(w.laborerX.profile._id).lean();
    const response = await authed(api, w.laborerX.token).patch(`/api/laborers/${w.laborerX.profile._id}`).send({ age: 17 });

    expect(response.status).toBe(400);
    expect(response.body.details).toContainEqual({ field: 'age', message: 'Age must be at least 18' });
    expect((await Laborer.findById(w.laborerX.profile._id).lean()).updatedAt).toEqual(before.updatedAt);
  });

  it('200 for age 18, the youngest allowed', async () => {
    const w = await buildWorld();
    const response = await authed(api, w.laborerX.token).patch(`/api/laborers/${w.laborerX.profile._id}`).send({ age: 18 });

    expect(response.status).toBe(200);
    expect(response.body.age).toBe(18);
  });

  it('400 for an empty body, and for a body with only unknown fields', async () => {
    const w = await buildWorld();
    const patch = (body) => authed(api, w.laborerX.token).patch(`/api/laborers/${w.laborerX.profile._id}`).send(body);
    expect((await patch({})).status).toBe(400);
    expect((await patch({ role: 'admin' })).status).toBe(400);
  });
});
