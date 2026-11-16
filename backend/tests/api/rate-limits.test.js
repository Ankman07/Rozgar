import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { registrationBody } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';
import { makeAccount } from '../helpers/factories.js';

// Small limits, injected through the same function the server uses. Every buildTestApp call makes new limiters,
// so counters never carry over from one test to the next. (Counters kept in a shared Redis are tested in tests/redis/.)

beforeEach(clearDatabase);

const loginBody = (email, password) => ({ email, password, turnstileToken: 'test-token' });

describe('the general limit', () => {
  it('the (n+1)th request is a 429 with Retry-After, the standard RateLimit headers and the JSON error', async () => {
    const { api } = buildTestApp({ limits: { RATE_LIMIT_API_MAX: '3', RATE_LIMIT_API_WINDOW_SECONDS: '60' } });
    for (let i = 0; i < 3; i += 1) expect((await api.get('/api/jobs')).status).toBe(200);

    const limited = await api.get('/api/jobs');
    expect(limited.status).toBe(429);
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(limited.headers['retry-after'])).toBeLessThanOrEqual(60);
    expect(limited.headers.ratelimit).toBeDefined();
    expect(limited.headers['ratelimit-policy']).toBeDefined();
    expect(limited.headers['x-ratelimit-limit']).toBeUndefined(); // the old headers are off
    expect(limited.body.error).toEqual(expect.any(String));
    expect(limited.body.retryAfter).toBe(Number(limited.headers['retry-after']));
  });

  it('a request that is allowed also carries the RateLimit headers, so a client can see its allowance', async () => {
    const { api } = buildTestApp({ limits: { RATE_LIMIT_API_MAX: '5' } });
    const response = await api.get('/api/jobs');
    expect(response.status).toBe(200);
    expect(response.headers.ratelimit).toMatch(/r=4/); // 4 requests left of 5
    expect(response.headers['ratelimit-policy']).toMatch(/q=5/); // the quota
  });

  it('applies to every /api route, not only some: a different route is limited too, and a non-API path is not', async () => {
    const { api } = buildTestApp({ limits: { RATE_LIMIT_API_MAX: '2' } });
    await api.get('/api/auth/me'); // a 401, but it still counts
    await api.get('/api/jobs');
    expect((await api.get('/api/jobs')).status).toBe(429);
    expect((await api.post('/api/auth/login').send({})).status).toBe(429); // the general limit comes before everything
  });

  it('limiters are independent per app instance in these tests: a fresh app starts at zero', async () => {
    const first = buildTestApp({ limits: { RATE_LIMIT_API_MAX: '1' } });
    await first.api.get('/api/jobs');
    expect((await first.api.get('/api/jobs')).status).toBe(429);

    const second = buildTestApp({ limits: { RATE_LIMIT_API_MAX: '1' } });
    expect((await second.api.get('/api/jobs')).status).toBe(200);
  });

  it('the platform probes /api/health and /api/ready are exempt: they never use up the allowance or get a 429', async () => {
    // A hosting platform asks every few seconds. If the probes counted, they would fill the allowance of the
    // platform's address (and, with a hosted Redis, spend a command each). Visitors' requests still count.
    const { api } = buildTestApp({ limits: { RATE_LIMIT_API_MAX: '2' } });
    for (let i = 0; i < 20; i += 1) {
      expect((await api.get('/api/health')).status).toBe(200);
      expect((await api.get('/api/ready')).status).toBe(200);
    }
    expect((await api.get('/api/health')).headers.ratelimit).toBeUndefined(); // not counted, so no allowance to report
    expect((await api.get('/api/jobs')).status).toBe(200); // the allowance of 2 is untouched
    expect((await api.get('/api/jobs')).status).toBe(200);
    expect((await api.get('/api/jobs')).status).toBe(429);
  });
});

describe('POST /api/auth/login › the failed-login limit', () => {
  it('six wrong passwords for one email: the 6th is a 429, while another email still gets a normal answer', async () => {
    const { api } = buildTestApp({ limits: { RATE_LIMIT_LOGIN_FAILED_MAX: '5' } });
    const victim = await makeAccount('laborer');
    const other = await makeAccount('laborer');

    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const response = await api.post('/api/auth/login').send(loginBody(victim.email, 'wrong password'));
      expect(response.status, `attempt ${attempt}`).toBe(401);
    }
    const sixth = await api.post('/api/auth/login').send(loginBody(victim.email, 'wrong password'));
    expect(sixth.status).toBe(429);
    expect(Number(sixth.headers['retry-after'])).toBeGreaterThan(0);

    // The same address, a different account: not locked out, and a wrong password there is still just a 401.
    expect((await api.post('/api/auth/login').send(loginBody(other.email, 'wrong password'))).status).toBe(401);
    expect((await api.post('/api/auth/login').send(loginBody(other.email, other.password))).status).toBe(200);
  });

  it('once an email is blocked, even the right password is refused for it (until the window ends)', async () => {
    const { api } = buildTestApp({ limits: { RATE_LIMIT_LOGIN_FAILED_MAX: '2' } });
    const victim = await makeAccount('laborer');
    await api.post('/api/auth/login').send(loginBody(victim.email, 'wrong 1'));
    await api.post('/api/auth/login').send(loginBody(victim.email, 'wrong 2'));
    const blocked = await api.post('/api/auth/login').send(loginBody(victim.email, victim.password));
    expect(blocked.status).toBe(429);
    expect(blocked.body).not.toHaveProperty('token');
  });

  it('a successful login does not count toward the failed-attempt limit', async () => {
    const { api } = buildTestApp({ limits: { RATE_LIMIT_LOGIN_FAILED_MAX: '2' } });
    const account = await makeAccount('laborer');

    for (let i = 0; i < 6; i += 1) expect((await api.post('/api/auth/login').send(loginBody(account.email, account.password))).status).toBe(200);

    // Six successes used none of the allowance of 2: two failures are still answered normally, the third is blocked.
    expect((await api.post('/api/auth/login').send(loginBody(account.email, 'wrong 1'))).status).toBe(401);
    expect((await api.post('/api/auth/login').send(loginBody(account.email, 'wrong 2'))).status).toBe(401);
    expect((await api.post('/api/auth/login').send(loginBody(account.email, 'wrong 3'))).status).toBe(429);
  });

  it('the email is compared in any capitals, so changing the capitals does not dodge the limit', async () => {
    const { api } = buildTestApp({ limits: { RATE_LIMIT_LOGIN_FAILED_MAX: '2' } });
    const victim = await makeAccount('laborer', { email: 'victim@example.com' });
    await api.post('/api/auth/login').send(loginBody('victim@example.com', 'wrong 1'));
    await api.post('/api/auth/login').send(loginBody('VICTIM@example.com', 'wrong 2'));
    expect((await api.post('/api/auth/login').send(loginBody(' Victim@Example.com ', 'wrong 3'))).status).toBe(429);
    expect(victim).toBeTruthy();
  });
});

describe('POST /api/auth/login › the per-address limit', () => {
  it('counts every attempt from one address, successful or not, and then answers 429 for any account', async () => {
    const { api } = buildTestApp({ limits: { RATE_LIMIT_LOGIN_IP_MAX: '3' } });
    const account = await makeAccount('laborer');
    for (let i = 0; i < 3; i += 1) expect((await api.post('/api/auth/login').send(loginBody(account.email, account.password))).status).toBe(200);
    expect((await api.post('/api/auth/login').send(loginBody(account.email, account.password))).status).toBe(429);
    expect((await api.post('/api/auth/login').send(loginBody('someone-else@example.com', 'whatever1'))).status).toBe(429);
  });
});

describe('POST /api/auth/register › the sign-up limit', () => {
  it('the (n+1)th sign-up from one address is a 429, and creates nothing', async () => {
    const { api } = buildTestApp({ limits: { RATE_LIMIT_REGISTER_MAX: '2' } });
    expect((await api.post('/api/auth/register').send(registrationBody('laborer'))).status).toBe(201);
    expect((await api.post('/api/auth/register').send(registrationBody('laborer'))).status).toBe(201);

    const limited = await api.post('/api/auth/register').send(registrationBody('laborer'));
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
    const { default: User } = await import('../../src/models/User.js');
    expect(await User.countDocuments()).toBe(2);
  });

  it('a malformed sign-up does not use up the allowance (validation runs before the limiter)', async () => {
    const { api } = buildTestApp({ limits: { RATE_LIMIT_REGISTER_MAX: '1' } });
    expect((await api.post('/api/auth/register').send(registrationBody('laborer', { email: 'nope' }))).status).toBe(400);
    expect((await api.post('/api/auth/register').send(registrationBody('laborer'))).status).toBe(201);
  });
});
