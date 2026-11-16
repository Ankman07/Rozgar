import mongoose from 'mongoose';
import { createApp } from './app.js';
import { createCache, parseCacheTtl } from './cache/cache.js';
import { initCache } from './cache/index.js';
import { createRedisConnection } from './cache/redisClient.js';
import { connectDatabase } from './config/db.js';
import { validateProductionConfig } from './config/production.js';
import { getTurnstileConfig } from './config/turnstile.js';
import { createRateLimiters } from './middleware/rateLimiters.js';
import { verifyTurnstile } from './services/turnstile.js';
import { createShutdown } from './shutdown.js';

// The only place that builds the real collaborators and hands them to createApp (see app.js). Tests call the
// same functions with fakes.
// In development MONGODB_URI, PORT and JWT_SECRET come from .env (loaded by `node --env-file=.env`, see package.json).
// In production there is no .env file: the hosting platform puts the settings in the environment (npm run start:prod).
const { MONGODB_URI, PORT = 5000, JWT_SECRET } = process.env;
const production = process.env.NODE_ENV === 'production';

// In production, refuse to start with any unsafe setting, and say all of them at once. A crash here is much better
// than an insecure server that runs. (The messages never contain a value.)
if (production) {
  try {
    validateProductionConfig(process.env);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}

if (!MONGODB_URI) {
  console.error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

// A short or missing secret would make login tokens easy to forge, so refuse to start instead.
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('JWT_SECRET is missing or shorter than 32 characters. See .env.example for how to generate one.');
  process.exit(1);
}

// Turnstile is a security gate with no off switch, so a missing secret (or a test secret in production) stops the
// server here instead of surfacing as a failed login later.
try {
  getTurnstileConfig();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

await connectDatabase(MONGODB_URI);
console.log('Connected to MongoDB');

// The Redis connection and the cache on top of it. Nothing connects until redis.start() below.
const redis = createRedisConnection({ url: process.env.REDIS_URL });
initCache(createCache({ client: redis.client, isReady: redis.isReady, ttlSeconds: parseCacheTtl(process.env.CACHE_TTL_SECONDS) }));

// One JSON line per request (see middleware/requestLogger.js): always in production, and in development when asked for.
const requestLog = production || process.env.LOG_REQUESTS === 'true' ? (line) => console.log(line) : null;

const app = createApp({ limiters: createRateLimiters({ redis }), verifyTurnstile, requestLog });

// Redis connects in the background: the server does not wait for it, and works without it.
redis.start();
console.log(`Caching: ${redis.describe()}`);

const server = app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));

// On Ctrl+C or a stop signal (a deploy sends SIGTERM): stop taking requests, let the running ones finish, close Redis
// and MongoDB, then exit. If that takes more than 10 seconds, exit anyway (see shutdown.js).
const shutdown = createShutdown({ server, closers: [() => redis.close(), () => mongoose.disconnect()] });
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
