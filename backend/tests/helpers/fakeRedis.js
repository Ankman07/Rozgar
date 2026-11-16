// A stand-in for the Redis client, with the three calls the cache makes (get, set, incr), kept in a Map.
// `mode` lets a test break it on purpose: 'ok', 'fail' (every call rejects) or 'hang' (no call ever answers).
// This is not Redis: it has no expiry and no network. Tests that need the real thing live in tests/redis/.
export const createFakeRedis = () => {
  const store = new Map();
  const client = {
    isReady: true,
    mode: 'ok',
    store,
    calls: [],
    async get(key) {
      return act(client, 'get', key, () => store.get(key) ?? null);
    },
    async set(key, value) {
      return act(client, 'set', key, () => {
        store.set(key, value);
        return 'OK';
      });
    },
    async incr(key) {
      return act(client, 'incr', key, () => {
        const next = Number(store.get(key) ?? 0) + 1;
        store.set(key, String(next));
        return next;
      });
    },
  };
  return client;
};

const act = (client, name, key, work) => {
  client.calls.push([name, key]);
  if (client.mode === 'fail') return Promise.reject(new Error('fake Redis is down'));
  if (client.mode === 'hang') return new Promise(() => {}); // never answers; the cache's own timeout must save the request
  return Promise.resolve(work());
};
