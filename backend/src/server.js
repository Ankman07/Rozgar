import mongoose from 'mongoose';
import { createApp } from './app.js';
import { createCache, parseCacheTtl } from './cache/cache.js';
import { initCache } from './cache/index.js';
import { createRedisConnection } from './cache/redisClient.js';
import { connectDatabase } from './config/db.js';
import { getTurnstileConfig } from './config/turnstile.js';
import { createRateLimiters } from './middleware/rateLimiters.js';
import { verifyTurnstile } from './services/turnstile.js';

// The only place that builds the real collaborators and hands them to createApp (see app.js). Tests call the
// same functions with fakes.
// MONGODB_URI, PORT and JWT_SECRET come from .env (loaded by `node --env-file=.env`, see package.json).
const { MONGODB_URI, PORT = 5000, JWT_SECRET } = process.env;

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

const app = createApp({ limiters: createRateLimiters({ redis }), verifyTurnstile });

// Redis connects in the background: the server does not wait for it, and works without it.
redis.start();
console.log(`Caching: ${redis.describe()}`);

const server = app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));

// On Ctrl+C or a stop signal: stop taking requests, close Redis and MongoDB, then exit.
const shutdown = async (signal) => {
  console.log(`${signal} received, shutting down`);
  server.close();
  await redis.close();
  await mongoose.disconnect();
  process.exit(0);
};
process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
