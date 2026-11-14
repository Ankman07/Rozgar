import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRedisConnection } from './redisClient.js';
import { createThrottledWarn } from './throttledWarn.js';

test('throttle: the first message is written, the rest inside the interval are not', () => {
  const written = [];
  let time = 0;
  const warn = createThrottledWarn((m) => written.push(m), { intervalMs: 30_000, now: () => time });
  assert.equal(warn('first'), true);
  time = 5_000;
  assert.equal(warn('second'), false);
  time = 29_999;
  assert.equal(warn('third'), false);
  assert.deepEqual(written, ['first']);
});

test('throttle: after the interval it writes again and says how many it skipped', () => {
  const written = [];
  let time = 0;
  const warn = createThrottledWarn((m) => written.push(m), { intervalMs: 30_000, now: () => time });
  warn('down');
  for (let i = 0; i < 5; i += 1) warn('down');
  time = 30_000;
  warn('down');
  assert.equal(written.length, 2);
  assert.match(written[1], /5 similar warnings suppressed/);
});

test('no URL: Redis is off, nothing connects, and every method is safe to call', async () => {
  const redis = createRedisConnection({ url: undefined });
  assert.equal(redis.enabled, false);
  assert.equal(redis.client, null);
  assert.equal(redis.isReady(), false);
  redis.start();
  await redis.close();
  assert.match(redis.describe(), /off/);
});

// A stand-in for the redis client factory, recording how the client was configured.
const fakeFactory = () => {
  const record = { options: null, handlers: {}, connected: 0, closed: 0 };
  const createClientFn = (options) => {
    record.options = options;
    return {
      isReady: false,
      on(event, handler) {
        record.handlers[event] = handler;
      },
      connect() {
        record.connected += 1;
        return Promise.reject(new Error('ECONNREFUSED'));
      },
      async close() {
        record.closed += 1;
      },
      destroy() {},
    };
  };
  return { record, createClientFn };
};

test('the client is created with the offline queue off, a short connect timeout and a capped backoff', () => {
  const { record, createClientFn } = fakeFactory();
  createRedisConnection({ url: 'redis://localhost:6379', createClientFn, log: { warn() {}, info() {} } });
  assert.equal(record.options.disableOfflineQueue, true);
  assert.equal(record.options.socket.connectTimeout, 1000);
  const backoff = record.options.socket.reconnectStrategy;
  assert.equal(backoff(0), 100);
  assert.equal(backoff(1), 200);
  assert.equal(backoff(20), 5000); // capped
  assert.equal(backoff(1000), 5000);
});

test('nothing connects until start(), and start() does not wait or throw when Redis is down', async () => {
  const { record, createClientFn } = fakeFactory();
  const redis = createRedisConnection({ url: 'redis://localhost:6379', createClientFn, log: { warn() {}, info() {} } });
  assert.equal(record.connected, 0);
  redis.start();
  redis.start(); // a second call does nothing
  assert.equal(record.connected, 1);
  await new Promise((resolve) => setImmediate(resolve)); // let the rejected connect settle: no crash
});

test('error events are handled and throttled, never thrown', () => {
  const { record, createClientFn } = fakeFactory();
  const warnings = [];
  createRedisConnection({ url: 'redis://localhost:6379', createClientFn, log: { warn: (m) => warnings.push(m), info() {} } });
  for (let i = 0; i < 100; i += 1) record.handlers.error(new Error('ECONNREFUSED'));
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /ECONNREFUSED/);
});

test('describe() shows the host and never a password', () => {
  const { createClientFn } = fakeFactory();
  const secret = ['fake', 'pw'].join('-');
  const url = ['rediss://default', `${secret}@localhost`, '6380'].join(':'); // a made-up password, assembled from parts
  const redis = createRedisConnection({ url, createClientFn, log: { warn() {}, info() {} } });
  assert.equal(redis.describe(), 'on (Redis at localhost:6380)');
  assert.ok(!redis.describe().includes(secret));
});
