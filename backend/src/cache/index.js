import { createCache } from './cache.js';

// The cache the app uses, behind one stable object. Controllers and the model hooks import `cache` from here;
// which cache is behind it is decided in one place: server.js calls initCache(...) with the real one, and a test
// calls the same function with a cache built on a fake client.
//
// Until initCache is called there is no cache at all: every call resolves with "nothing cached" (getVersion gives
// null, wrap runs the loader), so a model hook that fires before the app is wired cannot fail a write.
const noCache = createCache({});
let active = noCache;

// Chooses the cache behind `cache`. Call it with no argument to go back to "no cache".
export const initCache = (next = noCache) => {
  active = next;
  return active;
};

// A thin forwarding object rather than the cache itself, so a module that imported it before initCache ran
// (the model hooks are registered when the models are imported) still reaches the current one.
export const cache = {
  get enabled() {
    return active.enabled;
  },
  get prefix() {
    return active.prefix;
  },
  ready: () => active.ready(),
  get: (...args) => active.get(...args),
  set: (...args) => active.set(...args),
  getVersion: (...args) => active.getVersion(...args),
  incrVersion: (...args) => active.incrVersion(...args),
  wrap: (...args) => active.wrap(...args),
};
