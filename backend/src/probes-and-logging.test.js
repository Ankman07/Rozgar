import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';

// /api/health, /api/ready, the request log and the error log, with no database.

const passThrough = (req, res, next) => next();
const limiters = { api: passThrough, loginIp: passThrough, loginFailed: passThrough, register: passThrough };
const verifyTurnstile = async () => ({ ok: true });
const build = (extra = {}) => createApp({ limiters, verifyTurnstile, ...extra });

afterEach(() => vi.restoreAllMocks());

describe('GET /api/health (liveness)', () => {
  it('says the process is up, and nothing else', async () => {
    const response = await request(build()).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('does not look at the database: it answers 200 even when the database is down', async () => {
    const isDatabaseReady = vi.fn(() => false);
    const response = await request(build({ isDatabaseReady })).get('/api/health');
    expect(response.status).toBe(200);
    expect(isDatabaseReady).not.toHaveBeenCalled();
  });
});

describe('GET /api/ready (readiness)', () => {
  it('200 { status: "ready" } when the database is connected, and nothing else', async () => {
    const response = await request(build({ isDatabaseReady: () => true })).get('/api/ready');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ready' });
  });

  it('503 { status: "not_ready" } when it is not, and nothing else (no host, no error message)', async () => {
    const response = await request(build({ isDatabaseReady: () => false })).get('/api/ready');
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'not_ready' });
  });

  it('by default it asks the real Mongoose connection, which in this test was never opened: 503', async () => {
    const response = await request(build()).get('/api/ready');
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'not_ready' });
  });

  it('does not depend on Redis: the cache is optional, so only the database decides', async () => {
    // The app here has no cache and no Redis at all, and is still ready.
    const response = await request(build({ isDatabaseReady: () => true })).get('/api/ready');
    expect(response.status).toBe(200);
  });
});

describe('the request log', () => {
  const run = async (callApp) => {
    const lines = [];
    const app = build({ requestLog: (line) => lines.push(line) });
    await callApp(request(app));
    return lines;
  };

  it('writes one JSON line per request, with exactly these fields', async () => {
    const lines = await run((api) => api.get('/api/nope'));
    expect(lines).toHaveLength(1);
    const entry = JSON.parse(lines[0]);
    expect(Object.keys(entry).sort()).toEqual(['cache', 'durationMs', 'method', 'path', 'requestId', 'status', 'time']);
    expect(entry).toMatchObject({ method: 'GET', path: '/api/nope', status: 404, cache: null });
    expect(entry.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(Number.isInteger(entry.durationMs)).toBe(true);
    expect(new Date(entry.time).toString()).not.toBe('Invalid Date');
  });

  it('returns the same request id to the client in X-Request-Id, and every request gets a different one', async () => {
    const lines = [];
    const api = request(build({ requestLog: (line) => lines.push(line) }));
    const first = await api.get('/api/nope');
    const second = await api.get('/api/nope');
    expect(first.headers['x-request-id']).toBe(JSON.parse(lines[0]).requestId);
    expect(second.headers['x-request-id']).toBe(JSON.parse(lines[1]).requestId);
    expect(first.headers['x-request-id']).not.toBe(second.headers['x-request-id']);
  });

  it('sets the id even when nothing is being logged', async () => {
    const response = await request(build()).get('/api/health');
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('logs a request that a later middleware refuses (a limiter says no), because the logger is first', async () => {
    const refuse = (req, res) => res.status(429).json({ error: 'slow down' });
    const lines = [];
    const app = createApp({ limiters: { ...limiters, api: refuse }, verifyTurnstile, requestLog: (line) => lines.push(line) });
    await request(app).get('/api/nope');
    expect(JSON.parse(lines[0]).status).toBe(429);
  });

  it('a request carrying a password, a token, an email and a query string leaves none of them in the log line', async () => {
    const PASSWORD = 'correct-horse-battery-staple-9';
    const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.recognisable-payload.recognisable-signature';
    const EMAIL = 'someone.private@example.com';
    const QUERY_SECRET = 'query-string-secret-value';
    const lines = await run((api) =>
      api
        .post(`/api/auth/login?token=${QUERY_SECRET}&email=${EMAIL}`)
        .set('Authorization', `Bearer ${TOKEN}`)
        .set('Cookie', 'session=recognisable-cookie-value')
        // No email in the body, so validation answers 400 and no database is needed in this unit test.
        // (tests/api/request-log.test.js does the same with a real login against a real database.)
        .send({ password: PASSWORD, turnstileToken: 'recognisable-captcha-token' })
    );

    expect(lines).toHaveLength(1);
    const line = lines[0];
    for (const secret of [PASSWORD, TOKEN, EMAIL, QUERY_SECRET, 'recognisable-cookie-value', 'recognisable-captcha-token', 'Bearer', 'password', 'authorization']) {
      expect(line.toLowerCase(), `the log line contains "${secret}"`).not.toContain(secret.toLowerCase());
    }
    expect(JSON.parse(line).path).toBe('/api/auth/login'); // the path stays, the query string goes
  });

  it('records the X-Cache value when the response has one', async () => {
    // A tiny app with a route that sets the header the way the job list does, to test the logger on its own.
    const lines = [];
    const { default: express } = await import('express');
    const { createRequestLogger } = await import('./middleware/requestLogger.js');
    const small = express();
    small.use(createRequestLogger({ write: (line) => lines.push(line) }));
    small.get('/x', (req, res) => res.set('X-Cache', 'HIT').json({}));
    await request(small).get('/x');
    expect(JSON.parse(lines.at(-1)).cache).toBe('HIT');
  });
});

describe('the error log', () => {
  it('an unexpected error gives the client the generic message and the log the error and the request id', async () => {
    const written = [];
    vi.spyOn(console, 'error').mockImplementation((line) => written.push(line));
    const app = build({ isDatabaseReady: () => { throw new Error('boom: internal detail'); } });

    const response = await request(app).get('/api/ready');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Something went wrong' }); // nothing from the error reaches the client
    expect(JSON.stringify(response.body)).not.toContain('boom');
    const entry = JSON.parse(written[0]);
    expect(entry).toMatchObject({ level: 'error', message: 'boom: internal detail', requestId: response.headers['x-request-id'] });
    expect(entry.stack).toContain('boom');
  });

  it('does not log the request body or headers with the error', async () => {
    const written = [];
    vi.spyOn(console, 'error').mockImplementation((line) => written.push(line));
    const app = build({ isDatabaseReady: () => { throw new Error('boom'); } });
    // The ready route is a GET, so the body below is ignored by it, but the headers still arrive.
    await request(app).get('/api/ready?token=query-secret').set('Authorization', 'Bearer recognisable-token');
    expect(written[0]).not.toContain('recognisable-token');
    expect(written[0]).not.toContain('query-secret');
  });
});
