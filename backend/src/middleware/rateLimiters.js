import { createHash } from 'node:crypto';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { createThrottledWarn } from '../cache/throttledWarn.js';

// Rate limiting. Every number here is a STARTING VALUE chosen by design, not a measurement, and each can be
// changed with an environment variable (see .env.example). There is deliberately no switch that turns the
// limits off: to benchmark, raise the numbers.
//
// How it counts: express-rate-limit uses a FIXED WINDOW. The first request starts a window of `windowMs`; the
// count resets when the window ends. Its weakness: a client can send a full quota at the end of one window and
// another full quota at the start of the next, so a burst of up to twice the limit can pass in a short time.
const POLICIES = [
  // [name, env prefix, default max requests, default window in seconds]
  ['api', 'RATE_LIMIT_API', 300, 60], //                       every /api route, per client IP
  ['loginIp', 'RATE_LIMIT_LOGIN_IP', 20, 900], //                every login attempt, per client IP
  ['loginFailed', 'RATE_LIMIT_LOGIN_FAILED', 5, 900], //         FAILED logins, per client IP and email
  ['register', 'RATE_LIMIT_REGISTER', 5, 3600], //               sign-ups, per client IP
];

const wholeNumber = (value, fallback, name, minimum) => {
  if (value === undefined || value === '') return fallback;
  const number = Number(value);
  if (!Number.isInteger(number) || number < minimum || number > 1_000_000_000) {
    throw new Error(`${name} must be a whole number of at least ${minimum} (got "${value}")`);
  }
  return number;
};

// The limits as { api: { limit, windowMs }, loginIp, loginFailed, register }, from environment variables.
// A bad value is refused with a clear message instead of being quietly replaced by a default. Pure, so it can
// be unit-tested.
export const buildRateLimitConfig = (env = process.env) => {
  const config = {};
  for (const [name, prefix, defaultMax, defaultWindowSeconds] of POLICIES) {
    config[name] = {
      limit: wholeNumber(env[`${prefix}_MAX`], defaultMax, `${prefix}_MAX`, 1),
      windowMs: wholeNumber(env[`${prefix}_WINDOW_SECONDS`], defaultWindowSeconds, `${prefix}_WINDOW_SECONDS`, 1) * 1000,
    };
  }
  return config;
};

// TRUST_PROXY: how many reverse proxies sit in front of the API. Empty means none (the default).
// Behind a proxy, req.ip would be the proxy's address unless Express is told to read X-Forwarded-For, and every
// client would share one limit. Trusting too many hops is worse: a client could write its own X-Forwarded-For
// and pick any address. So it is a hop count, never "true".
export const parseTrustProxy = (value) => {
  if (value === undefined || value === '') return false;
  const hops = Number(value);
  if (!Number.isInteger(hops) || hops < 0 || hops > 10) {
    throw new Error(`TRUST_PROXY must be empty or a number of proxy hops from 0 to 10 (got "${value}")`);
  }
  return hops;
};

// A rate limit store backed by Redis, so counters are shared by every API instance and survive a restart.
// The real RedisStore uploads its Lua scripts when it is created, which fails if Redis is not up yet, so it is
// built the first time Redis is ready. Until then (and during an outage) it throws, and express-rate-limit's
// passOnStoreError lets the request through: the limit is lost, the API stays up.
class SharedRedisStore {
  localKeys = false; // the counters are not kept in this process

  constructor({ redis, prefix }) {
    this.redis = redis;
    this.prefix = prefix;
    this.pending = null;
  }

  init(options) {
    this.options = options;
  }

  inner() {
    if (!this.redis.isReady()) return Promise.reject(new Error('Redis is not ready'));
    if (!this.pending) {
      this.pending = (async () => {
        const store = new RedisStore({ sendCommand: (...args) => this.redis.client.sendCommand(args), prefix: this.prefix });
        await store.init(this.options);
        return store;
      })();
      this.pending.catch(() => {
        this.pending = null; // try again on the next request
      });
    }
    return this.pending;
  }

  async increment(key) {
    return (await this.inner()).increment(key);
  }

  async decrement(key) {
    return (await this.inner()).decrement(key);
  }

  async resetKey(key) {
    return (await this.inner()).resetKey(key);
  }

  async get(key) {
    return (await this.inner()).get(key);
  }
}

// Who is asking, as a short hash, so email addresses are not written into Redis keys.
const emailFingerprint = (email) =>
  typeof email === 'string' ? createHash('sha1').update(email.trim().toLowerCase()).digest('hex').slice(0, 16) : '';

// The client's address. ipKeyGenerator groups IPv6 addresses by their /56 subnet. Without it, someone with a
// whole IPv6 range could rotate addresses and never hit the limit.
const clientIp = (req) => ipKeyGenerator(req.ip ?? '');

// `redis` is the connection from cache/redisClient.js. Without one (or with Redis off) each limiter keeps its own
// in-process counter. server.js passes the real connection; tests pass a small config and no Redis.
// `keyPrefix` is only ever changed by the Redis tests, so a test run counts under its own namespace and can clean
// up exactly its own keys. The default is the real prefix.
export const createRateLimiters = ({ config = buildRateLimitConfig(), redis = { enabled: false }, log = console, keyPrefix = 'rozgar:rl' } = {}) => {
  // The library logs store errors through this. Without throttling an outage would log once per request.
  const warn = createThrottledWarn((message) => log.warn(message));
  const logger = {
    error: (err, message) => warn(`${message ?? 'Rate limiter error'} ${err?.message ?? ''}`.trim()),
    warn: () => {},
    info: () => {},
    debug: () => {},
  };

  const make = (name, policy, { message, keyGenerator, skipSuccessfulRequests = false }) =>
    rateLimit({
      windowMs: policy.windowMs,
      limit: policy.limit,
      identifier: name,
      standardHeaders: 'draft-8', // the combined RateLimit and RateLimit-Policy headers
      legacyHeaders: false, // no X-RateLimit-*
      passOnStoreError: true, // if the store fails, let the request through (fail open)
      skipSuccessfulRequests,
      keyGenerator,
      logger,
      // Redis when it is configured. Without Redis the default in-memory store is used: the limit still holds,
      // but per process, and it resets on restart. (When Redis is configured but down, limits are skipped.)
      ...(redis.enabled && { store: new SharedRedisStore({ redis, prefix: `${keyPrefix}:${name}:` }) }),
      // express-rate-limit has already set the Retry-After header when this runs. The number is repeated in
      // the body because a browser on another origin cannot read headers that are not exposed by CORS.
      handler: (req, res) => {
        res.status(429).json({ error: message, retryAfter: Number(res.getHeader('Retry-After')) || undefined });
      },
    });

  return {
    // Every /api route. Generous, because many real users can share one IP (mobile carriers, offices).
    api: make('api', config.api, {
      message: 'Too many requests. Please slow down and try again shortly.',
      keyGenerator: clientIp,
    }),
    // One machine trying many accounts.
    loginIp: make('login-ip', config.loginIp, {
      message: 'Too many login attempts from this address. Try again later.',
      keyGenerator: clientIp,
    }),
    // One machine hammering one account: only FAILED attempts count (a success does not). Keyed by IP AND email,
    // never by email alone, because a lockout by email alone lets anyone lock any user out.
    loginFailed: make('login-failed', config.loginFailed, {
      message: 'Too many failed login attempts for this account from this address. Try again later.',
      keyGenerator: (req) => `${clientIp(req)}|${emailFingerprint(req.body?.email)}`,
      skipSuccessfulRequests: true,
    }),
    register: make('register', config.register, {
      message: 'Too many sign-ups from this address. Try again later.',
      keyGenerator: clientIp,
    }),
  };
};
