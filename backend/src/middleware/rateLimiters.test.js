import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { buildRateLimitConfig, createRateLimiters, parseTrustProxy } from './rateLimiters.js';

test('defaults are the documented starting values', () => {
  assert.deepEqual(buildRateLimitConfig({}), {
    api: { limit: 300, windowMs: 60_000 },
    loginIp: { limit: 20, windowMs: 900_000 },
    loginFailed: { limit: 5, windowMs: 900_000 },
    register: { limit: 5, windowMs: 3_600_000 },
  });
});

test('environment variables override the defaults, and empty ones are ignored', () => {
  const config = buildRateLimitConfig({
    RATE_LIMIT_API_MAX: '100000',
    RATE_LIMIT_API_WINDOW_SECONDS: '10',
    RATE_LIMIT_LOGIN_FAILED_MAX: '3',
    RATE_LIMIT_REGISTER_MAX: '',
  });
  assert.deepEqual(config.api, { limit: 100000, windowMs: 10_000 });
  assert.equal(config.loginFailed.limit, 3);
  assert.equal(config.register.limit, 5); // an empty value means the default
  assert.equal(config.loginIp.limit, 20);
});

test('bad values are refused with a message that names the variable', () => {
  for (const [name, value] of [
    ['RATE_LIMIT_API_MAX', '0'],
    ['RATE_LIMIT_API_MAX', '-5'],
    ['RATE_LIMIT_API_MAX', 'lots'],
    ['RATE_LIMIT_LOGIN_IP_MAX', '1.5'],
    ['RATE_LIMIT_LOGIN_FAILED_WINDOW_SECONDS', '0'],
    ['RATE_LIMIT_REGISTER_WINDOW_SECONDS', 'abc'],
    ['RATE_LIMIT_API_MAX', '99999999999'],
  ]) {
    assert.throws(() => buildRateLimitConfig({ [name]: value }), (err) => err.message.includes(name) && err.message.includes(`"${value}"`), `${name}=${value}`);
  }
});

test('TRUST_PROXY: empty is off, a number is a hop count, anything else is refused', () => {
  assert.equal(parseTrustProxy(undefined), false);
  assert.equal(parseTrustProxy(''), false);
  assert.equal(parseTrustProxy('1'), 1);
  assert.equal(parseTrustProxy('0'), 0);
  assert.equal(parseTrustProxy('2'), 2);
  for (const bad of ['true', 'loopback', '-1', '1.5', '11', 'abc']) assert.throws(() => parseTrustProxy(bad), /TRUST_PROXY/, bad);
});

// A tiny real Express app using the limiters with the in-memory store (Redis off), to check the behaviour.
const startApp = async (config) => {
  const redis = { enabled: false, isReady: () => false };
  const limiters = createRateLimiters({ config, redis, log: { warn() {} } });
  const app = express();
  app.use('/api', limiters.api);
  app.use(express.json());
  app.post('/api/login', limiters.loginIp, limiters.loginFailed, (req, res) => {
    if (req.body.password === 'right') return res.json({ ok: true });
    return res.status(401).json({ error: 'Invalid email or password' });
  });
  app.post('/api/register', limiters.register, (req, res) => res.status(201).json({ ok: true }));
  app.get('/api/ping', (req, res) => res.json({ ok: true }));

  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body) =>
    fetch(`${base}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { base, post, close: () => new Promise((resolve) => server.close(resolve)) };
};

const wide = { limit: 1000, windowMs: 60_000 };

test('the general limit answers 429 with the JSON error shape, Retry-After and the RateLimit headers', async () => {
  const app = await startApp({ api: { limit: 3, windowMs: 60_000 }, loginIp: wide, loginFailed: wide, register: wide });
  try {
    for (let i = 0; i < 3; i += 1) assert.equal((await fetch(`${app.base}/api/ping`)).status, 200);
    const blocked = await fetch(`${app.base}/api/ping`);
    assert.equal(blocked.status, 429);
    const body = await blocked.json();
    assert.match(body.error, /Too many requests/);
    assert.ok(body.retryAfter >= 1 && body.retryAfter <= 60);
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
    assert.ok(blocked.headers.get('ratelimit'), 'RateLimit header missing');
    assert.ok(blocked.headers.get('ratelimit-policy'), 'RateLimit-Policy header missing');
    assert.equal(blocked.headers.get('x-ratelimit-limit'), null); // the legacy headers are off
  } finally {
    await app.close();
  }
});

test('the failed-login limit is per email: the 6th wrong password for one email is blocked, another email is not', async () => {
  const app = await startApp({ api: wide, loginIp: wide, loginFailed: { limit: 5, windowMs: 60_000 }, register: wide });
  try {
    for (let i = 0; i < 5; i += 1) assert.equal((await app.post('/api/login', { email: 'a@example.com', password: 'wrong' })).status, 401);
    assert.equal((await app.post('/api/login', { email: 'a@example.com', password: 'wrong' })).status, 429);
    assert.equal((await app.post('/api/login', { email: 'b@example.com', password: 'wrong' })).status, 401); // same IP, other account
  } finally {
    await app.close();
  }
});

test('the email is compared without regard to case or spaces', async () => {
  const app = await startApp({ api: wide, loginIp: wide, loginFailed: { limit: 2, windowMs: 60_000 }, register: wide });
  try {
    await app.post('/api/login', { email: 'a@example.com', password: 'wrong' });
    await app.post('/api/login', { email: ' A@Example.com ', password: 'wrong' });
    assert.equal((await app.post('/api/login', { email: 'A@EXAMPLE.COM', password: 'wrong' })).status, 429);
  } finally {
    await app.close();
  }
});

test('successful logins do not count against the failed-attempt limit', async () => {
  const app = await startApp({ api: wide, loginIp: wide, loginFailed: { limit: 3, windowMs: 60_000 }, register: wide });
  try {
    for (let i = 0; i < 10; i += 1) assert.equal((await app.post('/api/login', { email: 'a@example.com', password: 'right' })).status, 200);
    assert.equal((await app.post('/api/login', { email: 'a@example.com', password: 'wrong' })).status, 401); // still has its 3
  } finally {
    await app.close();
  }
});

test('the per-IP login limit counts every attempt, whatever the email', async () => {
  const app = await startApp({ api: wide, loginIp: { limit: 4, windowMs: 60_000 }, loginFailed: wide, register: wide });
  try {
    for (let i = 0; i < 4; i += 1) await app.post('/api/login', { email: `user${i}@example.com`, password: 'right' });
    const blocked = await app.post('/api/login', { email: 'another@example.com', password: 'right' });
    assert.equal(blocked.status, 429);
    assert.match((await blocked.json()).error, /login attempts from this address/);
  } finally {
    await app.close();
  }
});

test('registration is limited per IP', async () => {
  const app = await startApp({ api: wide, loginIp: wide, loginFailed: wide, register: { limit: 2, windowMs: 60_000 } });
  try {
    assert.equal((await app.post('/api/register', {})).status, 201);
    assert.equal((await app.post('/api/register', {})).status, 201);
    assert.equal((await app.post('/api/register', {})).status, 429);
  } finally {
    await app.close();
  }
});

test('the four limiters are separate: using one up does not touch the others', async () => {
  const app = await startApp({ api: wide, loginIp: wide, loginFailed: wide, register: { limit: 1, windowMs: 60_000 } });
  try {
    await app.post('/api/register', {});
    assert.equal((await app.post('/api/register', {})).status, 429);
    assert.equal((await app.post('/api/login', { email: 'a@example.com', password: 'right' })).status, 200);
    assert.equal((await fetch(`${app.base}/api/ping`)).status, 200);
  } finally {
    await app.close();
  }
});
