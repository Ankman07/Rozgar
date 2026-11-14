import { createClient } from 'redis';
import { createThrottledWarn } from './throttledWarn.js';

// A Redis connection that can never take the API down. Redis is an optimization, not a dependency:
// - with no URL it is simply off (`enabled` is false, `isReady()` is always false),
// - it connects in the background (start() does not wait, so the server starts at once),
// - disableOfflineQueue: while Redis is down, commands fail immediately instead of waiting in memory,
//   because a growing queue would delay every request and then flood Redis when it comes back,
// - a short connect timeout and a capped reconnect backoff keep the retrying cheap,
// - errors are logged through a throttle (one line per 30 seconds, not one per request).
//
// Nothing connects until start() is called (server.js does that), so importing a model in a unit test never
// opens a connection.
export const createRedisConnection = ({ url, log = console, createClientFn = createClient } = {}) => {
  if (!url) {
    return { enabled: false, client: null, isReady: () => false, start() {}, close: async () => {}, describe: () => 'off (REDIS_URL is not set)' };
  }

  const warn = createThrottledWarn((message) => log.warn(message));
  const client = createClientFn({
    url,
    disableOfflineQueue: true,
    socket: {
      connectTimeout: 1000,
      reconnectStrategy: (retries) => Math.min(100 * 2 ** retries, 5000), // 100 ms, 200, 400 ... capped at 5 s
    },
  });

  // Without an 'error' listener Node would treat a Redis error as an uncaught exception and crash.
  client.on('error', (err) => warn(`Redis error: ${err.message}. The API keeps serving from the database.`));
  client.on('ready', () => log.info('Redis is ready: caching and shared rate limits are on.'));

  let started = false;
  return {
    enabled: true,
    client,
    isReady: () => client.isReady,
    start() {
      if (started) return;
      started = true;
      // Not awaited on purpose: the server must not wait for Redis. Failures are retried in the background.
      client.connect().catch((err) => warn(`Redis connect failed: ${err.message}`));
    },
    async close() {
      if (!started) return;
      try {
        await client.close(); // lets pending commands finish; destroy() would drop them
      } catch {
        client.destroy();
      }
    },
    // Never includes a password: only the host and port.
    describe: () => `on (Redis at ${new URL(url).host})`,
  };
};
