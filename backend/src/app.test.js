import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from './app.js';

const passThrough = (req, res, next) => next();
const fakeLimiters = { api: passThrough, loginIp: passThrough, loginFailed: passThrough, register: passThrough };

describe('createApp', () => {
  it('refuses to build without its collaborators, so a missing limiter can never mean "no limit"', () => {
    expect(() => createApp()).toThrow(/needs/);
    expect(() => createApp({ limiters: fakeLimiters })).toThrow(/needs/);
    expect(() => createApp({ verifyTurnstile: async () => ({ ok: true }) })).toThrow(/needs/);
  });

  it('builds an app that answers GET /api/health without a database', async () => {
    const app = createApp({ limiters: fakeLimiters, verifyTurnstile: async () => ({ ok: true }) });
    const response = await request(app).get('/api/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('answers an unknown route with the JSON 404, and sets the security headers', async () => {
    const app = createApp({ limiters: fakeLimiters, verifyTurnstile: async () => ({ ok: true }) });
    const response = await request(app).get('/api/nope');
    expect(response.status).toBe(404);
    expect(response.body.error).toMatch(/Route not found/);
    expect(response.headers['x-content-type-options']).toBe('nosniff'); // helmet
  });

  it('two apps built from different collaborators do not share state', async () => {
    const calls = { a: 0, b: 0 };
    const limiterThatCounts = (name) => (req, res, next) => ((calls[name] += 1), next());
    const appA = createApp({ limiters: { ...fakeLimiters, api: limiterThatCounts('a') }, verifyTurnstile: async () => ({ ok: true }) });
    const appB = createApp({ limiters: { ...fakeLimiters, api: limiterThatCounts('b') }, verifyTurnstile: async () => ({ ok: true }) });
    // /api/nope goes through the rate limiter and ends in the 404 handler, without touching a database.
    // (/api/health does not: the platform probes are answered before the limiter.)
    await request(appA).get('/api/nope');
    await request(appA).get('/api/nope');
    await request(appB).get('/api/nope');
    expect(calls).toEqual({ a: 2, b: 1 });
  });

  it('exposes the cache and rate limit headers to browsers on other origins (CORS)', async () => {
    const app = createApp({ limiters: fakeLimiters, verifyTurnstile: async () => ({ ok: true }), corsOrigin: 'http://localhost:5173' });
    const response = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(response.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(response.headers['access-control-expose-headers']).toContain('X-Cache');
    expect(response.headers['access-control-expose-headers']).toContain('Retry-After');
  });
});
