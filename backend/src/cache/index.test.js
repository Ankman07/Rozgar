import { afterEach, describe, expect, it } from 'vitest';
import { cache, initCache } from './index.js';

afterEach(() => initCache()); // back to "no cache" so no test leaks its cache into the next

describe('the cache facade', () => {
  it('before initCache is called there is no cache, and no call fails or throws', async () => {
    expect(cache.enabled).toBe(false);
    expect(cache.ready()).toBe(false);
    expect(await cache.get('rozgar:x')).toBeNull();
    expect(await cache.getVersion()).toBeNull();
    expect(await cache.incrVersion()).toBeNull(); // what a model hook calls: it must be harmless
    const result = await cache.wrap('rozgar:x', async () => ({ answer: 42 }));
    expect(result).toEqual({ value: { answer: 42 }, cache: 'BYPASS' });
  });

  it('forwards every call to the cache given to initCache, even to code that imported `cache` earlier', async () => {
    const calls = [];
    const fake = {
      enabled: true,
      ready: () => true,
      get: async (key) => (calls.push(['get', key]), 'stored'),
      set: async (key) => (calls.push(['set', key]), true),
      getVersion: async () => (calls.push(['getVersion']), 7),
      incrVersion: async () => (calls.push(['incrVersion']), 8),
      wrap: async (key) => (calls.push(['wrap', key]), { value: 'v', cache: 'HIT' }),
    };
    const importedEarly = cache;
    initCache(fake);

    expect(importedEarly.enabled).toBe(true);
    expect(await importedEarly.get('k')).toBe('stored');
    expect(await importedEarly.getVersion()).toBe(7);
    expect(await importedEarly.incrVersion()).toBe(8);
    expect(await importedEarly.wrap('k2', async () => 1)).toEqual({ value: 'v', cache: 'HIT' });
    expect(calls.map(([name]) => name)).toEqual(['get', 'getVersion', 'incrVersion', 'wrap']);
  });

  it('initCache() with no argument goes back to no cache', async () => {
    initCache({ enabled: true, ready: () => true, getVersion: async () => 1 });
    expect(await cache.getVersion()).toBe(1);
    initCache();
    expect(await cache.getVersion()).toBeNull();
  });
});
