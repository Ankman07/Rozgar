import { DEFAULT_KEY_PREFIX } from './keys.js';
import { createThrottledWarn } from './throttledWarn.js';

// The key that holds the cache "version". Every cached list key contains the current version, so changing
// the number makes all older entries unreachable at once (they then expire on their own by TTL).
export const VERSION_KEY = `${DEFAULT_KEY_PREFIX}:version`; // rozgar:jobs:version

export const parseCacheTtl = (value) => {
  if (value === undefined || value === '') return 60;
  const seconds = Number(value);
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 86_400) {
    throw new Error(`CACHE_TTL_SECONDS must be a whole number from 1 to 86400 (got "${value}")`);
  }
  return seconds;
};

// A TTL spread by +/- `fraction` (10% by default). Entries written at the same moment would otherwise expire
// at the same moment and send a burst of identical queries to the database.
export const jitterTtl = (seconds, random = Math.random, fraction = 0.1) =>
  Math.max(1, Math.round(seconds * (1 + (random() * 2 - 1) * fraction)));

const withTimeout = (work, ms) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`cache call timed out after ${ms} ms`)), ms);
    Promise.resolve()
      .then(work)
      .then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (err) => {
          clearTimeout(timer);
          reject(err);
        }
      );
  });

// Cache-aside on top of an injected Redis client (a fake in tests). Every method resolves and never throws
// because of Redis: on any error or timeout the caller gets the database answer, only slower.
//
// client needs: get(key), set(key, value, options), incr(key). isReady() says whether Redis is usable now.
export const createCache = ({
  client,
  prefix = DEFAULT_KEY_PREFIX, // only the Redis tests change this (see keys.js)
  isReady = () => true,
  ttlSeconds = 60,
  timeoutMs = 100,
  maxBytes = 256 * 1024,
  random = Math.random,
  log = console,
  warn = createThrottledWarn((message) => log.warn(message)),
} = {}) => {
  const versionKey = `${prefix}:version`;
  const enabled = Boolean(client);
  const usable = () => enabled && isReady();

  // Runs one Redis call under the timeout. { ok: true, value } or { ok: false }; never throws.
  const attempt = async (label, call) => {
    if (!usable()) return { ok: false };
    try {
      return { ok: true, value: await withTimeout(call, timeoutMs) };
    } catch (err) {
      warn(`Cache ${label} failed (${err.message}). Serving from the database.`);
      return { ok: false };
    }
  };

  const byteLength = (text) => Buffer.byteLength(text);

  const store = async (key, text, seconds) => {
    if (byteLength(text) > maxBytes) return false; // too big to be worth keeping in memory
    const result = await attempt('set', () => client.set(key, text, { expiration: { type: 'EX', value: seconds } }));
    return result.ok;
  };

  const inFlight = new Map(); // key -> the shared promise of the load that is running now

  return {
    enabled,
    prefix, // the namespace of every key this cache writes
    ready: usable,

    // The stored text, or null if there is none or Redis cannot be reached.
    async get(key) {
      const result = await attempt('get', () => client.get(key));
      return result.ok && typeof result.value === 'string' ? result.value : null;
    },

    // Stores a value (text or JSON-able) for exactly `ttl` seconds. true if it was stored.
    async set(key, value, ttl = ttlSeconds) {
      const text = typeof value === 'string' ? value : JSON.stringify(value);
      if (text === undefined) return false;
      return store(key, text, ttl);
    },

    // The current version number (0 if never bumped), or null if Redis cannot be reached.
    async getVersion() {
      const result = await attempt('version read', () => client.get(versionKey));
      if (!result.ok) return null;
      const version = Number.parseInt(result.value ?? '0', 10);
      return Number.isNaN(version) ? 0 : version;
    },

    // Makes every cached list unreachable by moving to the next version. Returns the new version, or null
    // if Redis cannot be reached (then the cache just expires by TTL: stale for at most one TTL).
    async incrVersion() {
      const result = await attempt('version bump', () => client.incr(versionKey));
      return result.ok ? Number(result.value) : null;
    },

    // Cache-aside with single-flight. Resolves { value, cache }:
    //   cache 'HIT'    the value came from Redis
    //   cache 'MISS'   Redis was reachable, the value came from the loader and was stored (if small enough)
    //   cache 'BYPASS' Redis was off or unreachable, the value came from the loader
    // Concurrent calls for the same key share ONE load, including while Redis is down. The loader's own errors
    // are passed on and are never cached. With `bypass: true` Redis is neither read nor written (the caller
    // already knows it is unreachable) but concurrent calls still share one load.
    wrap(key, loader, { ttl = ttlSeconds, bypass = false } = {}) {
      const running = inFlight.get(key);
      if (running) return running;

      const load = (async () => {
        const read = bypass ? { ok: false } : await attempt('get', () => client.get(key));
        if (read.ok && typeof read.value === 'string') {
          try {
            return { value: JSON.parse(read.value), cache: 'HIT' };
          } catch {
            // A damaged entry is treated as a miss and overwritten below.
          }
        }

        const value = await loader();
        if (read.ok) {
          const text = JSON.stringify(value);
          if (text !== undefined) await store(key, text, jitterTtl(ttl, random));
        }
        return { value, cache: read.ok ? 'MISS' : 'BYPASS' };
      })().finally(() => inFlight.delete(key));

      inFlight.set(key, load);
      return load;
    },
  };
};
