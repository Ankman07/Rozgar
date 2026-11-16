import { beforeEach, describe, expect, it } from 'vitest';
import Laborer from '../../src/models/Laborer.js';
import User from '../../src/models/User.js';
import { acceptingVerifier, buildTestApp, verifierThatSays } from '../helpers/app.js';
import { registrationBody } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';
import { makeAccount } from '../helpers/factories.js';

beforeEach(clearDatabase);

describe('POST /api/auth/register › the captcha', () => {
  it('400 captcha_required when there is no token, and the verifier is never asked', async () => {
    const { api, verify } = buildTestApp();
    const { turnstileToken, ...withoutToken } = registrationBody('laborer');
    const response = await api.post('/api/auth/register').send(withoutToken);

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('captcha_required');
    expect(verify.calls).toHaveLength(0);
    expect(await User.countDocuments()).toBe(0);
  });

  it.each([
    ['invalid', 400, 'captcha_failed'],
    ['expired_or_used', 400, 'captcha_failed'],
    ['action_mismatch', 400, 'captcha_failed'],
    ['hostname_mismatch', 400, 'captcha_failed'],
    ['unavailable', 503, 'captcha_unavailable'],
  ])('when the verifier says %s: %i %s, and no user or profile is created', async (reason, status, code) => {
    const { api } = buildTestApp({ verifyTurnstile: verifierThatSays({ ok: false, reason }) });
    const response = await api.post('/api/auth/register').send(registrationBody('laborer'));

    expect(response.status).toBe(status);
    expect(response.body.code).toBe(code);
    expect(await User.countDocuments()).toBe(0); // the handler never ran
    expect(await Laborer.countDocuments()).toBe(0);
  });

  it('asks the verifier about this token for the "register" action', async () => {
    const { api, verify } = buildTestApp();
    await api.post('/api/auth/register').send({ ...registrationBody('laborer'), turnstileToken: 'token-for-register' });
    expect(verify.calls).toHaveLength(1);
    expect(verify.calls[0]).toMatchObject({ token: 'token-for-register', expectedAction: 'register' });
  });

  it('does not store the token, and does not send it back', async () => {
    const { api } = buildTestApp();
    const response = await api.post('/api/auth/register').send({ ...registrationBody('laborer'), turnstileToken: 'a-recognisable-token-value' });
    expect(response.status).toBe(201);

    const stored = JSON.stringify([await User.collection.find({}).toArray(), await Laborer.collection.find({}).toArray()]);
    expect(stored).not.toContain('a-recognisable-token-value');
    expect(JSON.stringify(response.body)).not.toContain('a-recognisable-token-value');
  });

  it('a malformed body is refused before the verifier is asked (cheap checks first)', async () => {
    const { api, verify } = buildTestApp();
    const response = await api.post('/api/auth/register').send(registrationBody('laborer', { email: 'nope' }));
    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Validation failed');
    expect(verify.calls).toHaveLength(0);
  });
});

describe('POST /api/auth/login › the captcha', () => {
  it('400 captcha_required when there is no token, and the verifier is never asked', async () => {
    const { api, verify } = buildTestApp();
    const { email, password } = await makeAccount('laborer');
    const response = await api.post('/api/auth/login').send({ email, password });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('captcha_required');
    expect(verify.calls).toHaveLength(0);
  });

  it('400 captcha_failed when the verifier says invalid: the right password does not get a token', async () => {
    const { api } = buildTestApp({ verifyTurnstile: verifierThatSays({ ok: false, reason: 'invalid' }) });
    const { email, password } = await makeAccount('laborer');
    const response = await api.post('/api/auth/login').send({ email, password, turnstileToken: 't' });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe('captcha_failed');
    expect(response.body).not.toHaveProperty('token');
  });

  it('503 captcha_unavailable when the verifier cannot answer (fail closed)', async () => {
    const { api } = buildTestApp({ verifyTurnstile: verifierThatSays({ ok: false, reason: 'unavailable' }) });
    const { email, password } = await makeAccount('laborer');
    const response = await api.post('/api/auth/login').send({ email, password, turnstileToken: 't' });

    expect(response.status).toBe(503);
    expect(response.body.code).toBe('captcha_unavailable');
    expect(response.body).not.toHaveProperty('token');
  });

  it('asks the verifier for the "login" action', async () => {
    const verify = acceptingVerifier();
    const { api } = buildTestApp({ verifyTurnstile: verify });
    const { email, password } = await makeAccount('laborer');
    await api.post('/api/auth/login').send({ email, password, turnstileToken: 'token-for-login' });
    expect(verify.calls[0]).toMatchObject({ token: 'token-for-login', expectedAction: 'login' });
  });

  it('a captcha that fails still counts against the login limiter, because the limiter runs first', async () => {
    const { api } = buildTestApp({
      verifyTurnstile: verifierThatSays({ ok: false, reason: 'invalid' }),
      limits: { RATE_LIMIT_LOGIN_FAILED_MAX: '2' },
    });
    const body = { email: 'someone@example.com', password: 'whatever1', turnstileToken: 't' };
    expect((await api.post('/api/auth/login').send(body)).status).toBe(400);
    expect((await api.post('/api/auth/login').send(body)).status).toBe(400);
    expect((await api.post('/api/auth/login').send(body)).status).toBe(429);
  });
});
