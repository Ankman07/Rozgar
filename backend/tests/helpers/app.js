import request from 'supertest';
import { createApp } from '../../src/app.js';
import { createCache } from '../../src/cache/cache.js';
import { initCache } from '../../src/cache/index.js';
import { buildRateLimitConfig, createRateLimiters } from '../../src/middleware/rateLimiters.js';

// A verifier that accepts every token and remembers how it was called. The real one talks to Cloudflare,
// which a test must never do.
export const acceptingVerifier = () => {
  const verify = async (args) => {
    verify.calls.push(args);
    return { ok: true };
  };
  verify.calls = [];
  return verify;
};

// A verifier that always answers with `result` (for example { ok: false, reason: 'invalid' }).
export const verifierThatSays = (result) => {
  const verify = async (args) => {
    verify.calls.push(args);
    return result;
  };
  verify.calls = [];
  return verify;
};

// Builds the app the way server.js does, with test collaborators:
//   verifyTurnstile  a fake (accepts everything by default)
//   limits           RATE_LIMIT_* values. By default every limit is huge, so a test only meets a limit when it sets one.
//   redisClient      a fake Redis client (tests/helpers/fakeRedis.js). Without one there is no cache.
//   cacheOptions     extra options for createCache, for example { timeoutMs: 20 } to make a hanging client quick to give up
// Returns { app, api, verify }. `api` is the Supertest entry point.
//   redis            a real Redis connection (createRedisConnection) for the rate limit counters: only the Redis tests use it
//   keyPrefix        the namespace the rate limit counters are written under (Redis tests only)
export const buildTestApp = ({ verifyTurnstile = acceptingVerifier(), limits = {}, redisClient = null, cacheOptions = {}, redis, keyPrefix } = {}) => {
  const config = buildRateLimitConfig({
    RATE_LIMIT_API_MAX: '1000000',
    RATE_LIMIT_LOGIN_IP_MAX: '1000000',
    RATE_LIMIT_LOGIN_FAILED_MAX: '1000000',
    RATE_LIMIT_REGISTER_MAX: '1000000',
    ...limits,
  });

  initCache(
    redisClient
      ? createCache({ client: redisClient, isReady: () => redisClient.isReady, log: { warn() {} }, ...cacheOptions })
      : undefined
  );

  // Every call builds new limiters, so each test starts with fresh counters: nothing is shared between tests.
  const limiters = createRateLimiters({ config, redis, keyPrefix, log: { warn() {} } });
  const app = createApp({ limiters, verifyTurnstile });
  return { app, api: request(app), verify: verifyTurnstile };
};
