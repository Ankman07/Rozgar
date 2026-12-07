import { beforeEach, describe, expect, it, vi } from 'vitest';
import Contractor from '../../src/models/Contractor.js';
import Laborer from '../../src/models/Laborer.js';
import User from '../../src/models/User.js';
import { buildTestApp } from '../helpers/app.js';
import { registrationBody } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';

let api;
beforeEach(async () => {
  await clearDatabase();
  ({ api } = buildTestApp());
});

const fieldsOf = (response) => (response.body.details ?? []).map((detail) => detail.field);

describe('POST /api/auth/register', () => {
  it('201 and a token for a laborer, and the response never contains a hash, a PAN or an Aadhaar number', async () => {
    const body = registrationBody('laborer', { profile: { aadhaar: '123456789012', contact: '9876543210' } });
    const response = await api.post('/api/auth/register').send(body);

    expect(response.status).toBe(201);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({ email: body.email, role: 'laborer' });
    expect(Object.keys(response.body).sort()).toEqual(['token', 'user']);
    const text = JSON.stringify(response.body);
    expect(text).not.toMatch(/passwordHash|pan|aadhaar|123456789012|9012/i);
    expect(text).not.toContain(body.password);
  });

  it('201 for a contractor, and the PAN is stored but not returned', async () => {
    const body = registrationBody('contractor', { profile: { pan: 'ABCDE1234F' } });
    const response = await api.post('/api/auth/register').send(body);

    expect(response.status).toBe(201);
    expect(JSON.stringify(response.body)).not.toContain('ABCDE1234F');
    const stored = await Contractor.findById(response.body.user.profile).select('+pan');
    expect(stored.pan).toBe('ABCDE1234F');
  });

  it('accepts a PAN typed in lowercase and stores it in uppercase', async () => {
    const response = await api.post('/api/auth/register').send(registrationBody('contractor', { profile: { pan: 'abcde1234f' } }));

    expect(response.status).toBe(201);
    const stored = await Contractor.findById(response.body.user.profile).select('+pan');
    expect(stored.pan).toBe('ABCDE1234F');
  });

  it('201 for a contractor who leaves the PAN empty, as the signup form now allows', async () => {
    const response = await api.post('/api/auth/register').send(registrationBody('contractor', { profile: { pan: '' } }));

    expect(response.status).toBe(201);
    const stored = await Contractor.findById(response.body.user.profile).select('+pan');
    expect(stored.pan).toBeUndefined();
  });

  it('stores a hash, not the password, and links the user to the new profile', async () => {
    const body = registrationBody('laborer');
    const response = await api.post('/api/auth/register').send(body);

    const user = await User.findOne({ email: body.email }).select('+passwordHash');
    expect(user.passwordHash).toMatch(/^\$2[aby]\$12\$/); // bcrypt, cost 12
    expect(user.passwordHash).not.toContain(body.password);
    expect(String(user.profile)).toBe(response.body.user.profile);
    expect(user.profileModel).toBe('Laborer');
    expect(await Laborer.countDocuments()).toBe(1);
  });

  it('keeps only the last 4 Aadhaar digits: the full number is nowhere in the database', async () => {
    const response = await api.post('/api/auth/register').send(registrationBody('laborer', { profile: { aadhaar: '123456789012' } }));
    expect(response.status).toBe(201);

    const raw = await Laborer.collection.findOne({});
    expect(raw.aadhaarLast4).toBe('9012');
    expect(JSON.stringify(raw)).not.toContain('123456789012');
    expect(raw).not.toHaveProperty('aadhaar');
  });

  it('accepts a 72-byte password and refuses a 73-byte one', async () => {
    const ok = await api.post('/api/auth/register').send(registrationBody('laborer', { password: 'a'.repeat(72) }));
    expect(ok.status).toBe(201);

    const tooLong = await api.post('/api/auth/register').send(registrationBody('laborer', { password: 'a'.repeat(73) }));
    expect(tooLong.status).toBe(400);
    expect(fieldsOf(tooLong)).toContain('password');
  });

  it.each([
    ['a bad email', { email: 'not-an-email' }, 'email'],
    ['a short password', { password: 'short' }, 'password'],
    ['a bad PAN', { profile: { pan: 'abc123' } }, 'profile.pan'],
    ['a bad Aadhaar number', { profile: { aadhaar: '12345' } }, 'profile.aadhaar'],
  ])('400 with the field named for %s', async (label, overrides, field) => {
    const role = field === 'profile.pan' ? 'contractor' : 'laborer';
    const response = await api.post('/api/auth/register').send(registrationBody(role, overrides));

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Validation failed');
    expect(fieldsOf(response)).toContain(field);
    expect(await User.countDocuments()).toBe(0);
    expect(await Laborer.countDocuments()).toBe(0);
    expect(await Contractor.countDocuments()).toBe(0);
  });

  it('400 when required profile fields are missing', async () => {
    const response = await api.post('/api/auth/register').send(registrationBody('laborer', { profile: { name: '' } }));
    expect(response.status).toBe(400);
    expect(fieldsOf(response)).toContain('profile.name');
  });

  it('400 for role admin: admins are never created through the API', async () => {
    const response = await api.post('/api/auth/register').send(registrationBody('laborer', { role: 'admin' }));
    expect(response.status).toBe(400);
    expect(fieldsOf(response)).toContain('role');
    expect(await User.countDocuments()).toBe(0);
  });

  it('ignores fields it does not know, so a client cannot set its own role or id', async () => {
    const response = await api.post('/api/auth/register').send({ ...registrationBody('laborer'), isAdmin: true, _id: '64b64b64b64b64b64b64b64b' });
    expect(response.status).toBe(201);
    const user = await User.findOne({});
    expect(user.role).toBe('laborer');
    expect(String(user._id)).not.toBe('64b64b64b64b64b64b64b64b');
  });

  it('409 when the email is taken, whatever the capitals, and no second profile is left behind', async () => {
    const first = registrationBody('laborer', { email: 'Ravi@Example.com' });
    expect((await api.post('/api/auth/register').send(first)).status).toBe(201);

    const second = await api.post('/api/auth/register').send(registrationBody('laborer', { email: 'ravi@example.com' }));
    expect(second.status).toBe(409);
    expect(await User.countDocuments()).toBe(1);
    expect(await Laborer.countDocuments()).toBe(1);
  });

  it('two sign-ups with the same email at the same moment: one 201, one 409, one profile (the unique index decides)', async () => {
    const body = registrationBody('laborer');
    const [a, b] = await Promise.all([api.post('/api/auth/register').send(body), api.post('/api/auth/register').send(body)]);

    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await User.countDocuments()).toBe(1);
    expect(await Laborer.countDocuments()).toBe(1); // the loser's profile was removed, not orphaned
  });

  it('500 and no orphan profile when creating the user fails after the profile was created', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {}); // the error handler logs unexpected errors
    vi.spyOn(User, 'create').mockRejectedValueOnce(new Error('simulated failure'));

    const response = await api.post('/api/auth/register').send(registrationBody('laborer'));

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Something went wrong' }); // no internals leaked
    expect(await Laborer.countDocuments()).toBe(0);
    expect(await User.countDocuments()).toBe(0);
  });

  it('400 for a body that is not JSON, and 413 for a body over 10 KB', async () => {
    const notJson = await api.post('/api/auth/register').set('Content-Type', 'application/json').send('{"email": ');
    expect(notJson.status).toBe(400);
    expect(notJson.body.error).toMatch(/not valid JSON/);

    const huge = await api.post('/api/auth/register').send({ ...registrationBody('laborer'), junk: 'x'.repeat(20_000) });
    expect(huge.status).toBe(413);
  });
});
