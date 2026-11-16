import { randomUUID } from 'node:crypto';
import { createRedisConnection } from '../../src/cache/redisClient.js';
import { assertLocalRedisUrl } from '../../src/utils/safety.js';

// The address of the Redis the tests may use, or undefined when the Redis tests should be skipped.
// TEST_REDIS_URL must be set on purpose, and must be a local address: anything else is refused with a message,
// never used. (REDIS_URL, the app's own setting, is never read by the tests.)
export const testRedisUrl = (env = process.env) => {
  const url = env.TEST_REDIS_URL;
  if (!url) return undefined;
  assertLocalRedisUrl(url, { scriptName: 'the Redis tests (TEST_REDIS_URL)' });
  return url;
};

// A namespace for this run: still starts with rozgar:, but unlike the real keys it carries a random id, so the tests
// never read, write or delete a key that belongs to anything else in that Redis.
export const newRunPrefix = () => `rozgar:test-${randomUUID()}`;

// A real connection through the project's own code, resolved once it is ready (no sleeping: it waits for the event).
export const connectForTests = async (url) => {
  const connection = createRedisConnection({ url, log: { warn() {}, info() {} } });
  const ready = new Promise((resolve) => connection.client.once('ready', resolve));
  connection.start();
  await ready;
  return connection;
};

// Deletes the keys that start with `prefix`, and only those. SCAN walks the keyspace a little at a time (unlike
// KEYS, which blocks Redis), and UNLINK frees the memory in the background. Never FLUSHALL, FLUSHDB or KEYS.
export const removeKeysWithPrefix = async (client, prefix) => {
  if (!prefix.startsWith('rozgar:test-')) throw new Error(`Refusing to clean up "${prefix}": a test prefix starts with rozgar:test-`);
  for await (const keys of client.scanIterator({ MATCH: `${prefix}*`, COUNT: 100 })) {
    if (keys.length > 0) await client.unlink(keys);
  }
};

// The keys that start with `prefix`, by SCAN.
export const keysWithPrefix = async (client, prefix) => {
  const found = [];
  for await (const keys of client.scanIterator({ MATCH: `${prefix}*`, COUNT: 100 })) found.push(...keys);
  return found;
};
