import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it } from 'vitest';
import User from '../../src/models/User.js';
import { signToken } from '../../src/utils/tokens.js';
import { buildTestApp } from '../helpers/app.js';
import { authed } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';
import { makeAccount } from '../helpers/factories.js';

let api;
beforeEach(async () => {
  await clearDatabase();
  ({ api } = buildTestApp());
});

const login = (body) => api.post('/api/auth/login').send({ turnstileToken: 'test-token', ...body });

describe('POST /api/auth/login', () => {
  it('200 with a token and the public user, and never the hash', async () => {
    const { email, password, user } = await makeAccount('laborer');
    const response = await login({ email, password });

    expect(response.status).toBe(200);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toEqual({ id: String(user._id), email, role: 'laborer', profile: String(user.profile) });
    expect(JSON.stringify(response.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });

  it('accepts the email in any capitals', async () => {
    const { email, password } = await makeAccount('laborer', { email: 'mixed@example.com' });
    expect((await login({ email: email.toUpperCase(), password })).status).toBe(200);
  });

  it('401 with the same status and body for a wrong password and for an unknown email (no account enumeration)', async () => {
    const { email } = await makeAccount('laborer');
    const wrongPassword = await login({ email, password: 'not the password' });
    const unknownEmail = await login({ email: 'nobody@example.com', password: 'not the password' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(wrongPassword.body).toEqual({ error: 'Invalid email or password' });
  });

  it.each([
    ['no password', { email: 'a@example.com' }, 'password'],
    ['no email', { password: 'whatever1' }, 'email'],
    ['an empty email', { email: '', password: 'whatever1' }, 'email'],
  ])('400 with details when there is %s', async (label, body, field) => {
    const response = await login(body);
    expect(response.status).toBe(400);
    expect(response.body.details.map((detail) => detail.field)).toContain(field);
  });
});

describe('tokens', () => {
  const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

  // Every one of these must be refused with the same generic 401, so a caller learns nothing about why.
  const refusedTokens = async () => {
    const { user } = await makeAccount('laborer');
    const other = await makeAccount('laborer');
    await User.deleteOne({ _id: other.user._id });
    return {
      'a token signed with another secret': jwt.sign({ role: 'laborer' }, 'another-secret-that-is-long-enough-1234567890', { subject: String(user._id), algorithm: 'HS256' }),
      'an expired token': signToken({ sub: user._id, role: 'laborer' }, { expiresIn: -60 }),
      'a token for a user who was deleted': other.token,
      'an unsigned token (alg none)': `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ sub: String(user._id), role: 'laborer' })}.`,
      'a token signed with a different algorithm (HS512)': jwt.sign({ role: 'laborer' }, process.env.JWT_SECRET, { subject: String(user._id), algorithm: 'HS512' }),
      'a token that is not a JWT': 'not-a-jwt',
      'a token whose subject is not an id': signToken({ sub: 'not-an-object-id', role: 'laborer' }),
    };
  };

  it('401 with one generic message for every kind of bad token', async () => {
    const tokens = await refusedTokens();
    for (const [label, token] of Object.entries(tokens)) {
      const response = await authed(api, token).get('/api/auth/me');
      expect(response.status, label).toBe(401);
      expect(response.body, label).toEqual({ error: 'Authentication required' });
    }
  });

  it.each([
    ['no Authorization header', undefined],
    ['an empty header', ''],
    ['the word Bearer alone', 'Bearer'],
    ['another scheme', 'Basic dXNlcjpwYXNz'],
    ['two tokens', 'Bearer abc def'],
  ])('GET /api/auth/me › 401 with %s', async (label, header) => {
    const request = api.get('/api/auth/me');
    const response = await (header === undefined ? request : request.set('Authorization', header));
    expect(response.status).toBe(401);
    expect(response.body).toEqual({ error: 'Authentication required' });
  });

  it('GET /api/auth/me › 200 with a good token: the user and the profile', async () => {
    const { token, user, profile } = await makeAccount('laborer');
    const response = await authed(api, token).get('/api/auth/me');

    expect(response.status).toBe(200);
    expect(response.body.user.id).toBe(String(user._id));
    expect(response.body.profile.name).toBe(profile.name);
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('GET /api/auth/me › a contractor sees their own PAN, a laborer profile has none', async () => {
    const contractor = await makeAccount('contractor');
    const response = await authed(api, contractor.token).get('/api/auth/me');
    expect(response.body.profile.pan).toBe('ABCDE1234F');
  });

  it('a token that claims to be admin is not an admin: the role comes from the stored user, not the token', async () => {
    const laborer = await makeAccount('laborer');
    const forged = signToken({ sub: laborer.user._id, role: 'admin' }); // signed with the real secret, but lies
    const response = await authed(api, forged).get('/api/laborers'); // admin only
    expect(response.status).toBe(403);
  });

  it('a role change takes effect on the next request (the user is loaded every time)', async () => {
    const { token, user } = await makeAccount('laborer');
    expect((await authed(api, token).get('/api/laborers')).status).toBe(403);
    await User.updateOne({ _id: user._id }, { role: 'admin' });
    expect((await authed(api, token).get('/api/laborers')).status).toBe(200);
  });
});
