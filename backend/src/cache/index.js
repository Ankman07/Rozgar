import { createCache, parseCacheTtl } from './cache.js';
import { createRedisConnection } from './redisClient.js';

// The one Redis connection and the one cache the app uses. Both are built from the environment when this file
// is first imported. Nothing connects until server.js calls redis.start().
export const redis = createRedisConnection({ url: process.env.REDIS_URL });

export const cache = createCache({
  client: redis.client,
  isReady: redis.isReady,
  ttlSeconds: parseCacheTtl(process.env.CACHE_TTL_SECONDS),
});
