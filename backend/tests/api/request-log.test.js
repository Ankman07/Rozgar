import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createRateLimiters } from '../../src/middleware/rateLimiters.js';
import { acceptingVerifier } from '../helpers/app.js';
import { clearDatabase } from '../helpers/db.js';
import { makeAccount, makeJob } from '../helpers/factories.js';

// The request log against the whole app and a real database: real logins, real lists. Whatever a request carries,
// the log line has only the documented fields.

beforeEach(clearDatabase);

const appWithLog = () => {
  const lines = [];
  const app = createApp({ limiters: createRateLimiters({ log: { warn() {} } }), verifyTurnstile: acceptingVerifier(), requestLog: (line) => lines.push(line) });
  return { api: request(app), lines };
};

describe('the request log › nothing private reaches it', () => {
  it('a successful login with a password, a token header and a query string: the line has none of them, and no email either', async () => {
    const { api, lines } = appWithLog();
    const account = await makeAccount('laborer', { email: 'private.person@example.com' });
    const TOKEN_IN_HEADER = `${account.token}`;

    const response = await api
      .post('/api/auth/login?session=query-secret-123')
      .set('Authorization', `Bearer ${TOKEN_IN_HEADER}`)
      .send({ email: account.email, password: account.password, turnstileToken: 'captcha-token-abc' });
    expect(response.status).toBe(200);

    const line = lines.at(-1);
    const issuedToken = response.body.token; // the token the server just handed out must not be logged either
    for (const secret of [account.password, account.email, TOKEN_IN_HEADER, issuedToken, 'query-secret-123', 'captcha-token-abc', 'private.person']) {
      expect(line, `the log line contains "${secret.slice(0, 12)}..."`).not.toContain(secret);
    }
    expect(JSON.parse(line)).toMatchObject({ method: 'POST', path: '/api/auth/login', status: 200, cache: null });
  });

  it('a registration with an identity number: the line does not contain it', async () => {
    const { api, lines } = appWithLog();
    await api.post('/api/auth/register').send({
      email: 'new.laborer@example.com',
      password: 'correct horse',
      role: 'laborer',
      profile: { name: 'Ravi Kumar', currentLocation: 'Pune', aadhaar: '123456789012', contact: '9876543210' },
      turnstileToken: 'test-token',
    });
    const line = lines.at(-1);
    for (const secret of ['123456789012', '9876543210', 'new.laborer', 'correct horse', 'Ravi Kumar']) expect(line).not.toContain(secret);
  });

  it('a search records the cache result and the path without the query', async () => {
    const { api, lines } = appWithLog();
    const owner = await makeAccount('contractor');
    await makeJob(owner.profile, { title: 'Findable welder' });

    await api.get('/api/jobs?q=findable+welder&location=pune');
    const entry = JSON.parse(lines.at(-1));
    expect(entry.path).toBe('/api/jobs');
    expect(entry.status).toBe(200);
    expect(entry.cache).toBe('BYPASS'); // no Redis in this app
    expect(lines.at(-1)).not.toContain('findable');
    expect(lines.at(-1)).not.toContain('pune');
  });

  it('every line is one valid JSON object: one request, one line', async () => {
    const { api, lines } = appWithLog();
    await api.get('/api/health');
    await api.get('/api/ready');
    await api.get('/api/auth/me');
    expect(lines).toHaveLength(3);
    for (const line of lines) expect(() => JSON.parse(line)).not.toThrow();
    expect(lines.map((line) => JSON.parse(line).status)).toEqual([200, 200, 401]);
  });
});

describe('GET /api/ready with the real database connection', () => {
  it('200 { status: "ready" } while connected', async () => {
    const { api } = appWithLog();
    const response = await api.get('/api/ready');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ready' });
  });
});
