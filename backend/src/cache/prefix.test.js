import { describe, expect, it } from 'vitest';
import { createCache, VERSION_KEY } from './cache.js';
import { DEFAULT_KEY_PREFIX, jobsListKey } from './keys.js';

// The optional prefix exists for the Redis tests. These check that leaving it out changes nothing.

describe('the key prefix', () => {
  const params = { page: 1, limit: 20 };

  it('defaults to the real prefix: keys are exactly what they were before the option existed', () => {
    expect(DEFAULT_KEY_PREFIX).toBe('rozgar:jobs');
    expect(VERSION_KEY).toBe('rozgar:jobs:version');
    expect(jobsListKey(params, 3)).toMatch(/^rozgar:jobs:list:v3:[0-9a-f]{40}$/);
    expect(jobsListKey(params, 3)).toBe(jobsListKey(params, 3, DEFAULT_KEY_PREFIX));
  });

  it('a custom prefix changes only the front of the key', () => {
    const real = jobsListKey(params, 3);
    const custom = jobsListKey(params, 3, 'rozgar:test-abc:jobs');
    expect(custom.startsWith('rozgar:test-abc:jobs:list:v3:')).toBe(true);
    expect(custom.split(':v3:')[1]).toBe(real.split(':v3:')[1]); // the hash of the search is the same
  });

  it('a cache with no prefix option reads and bumps the real version key; with one, its own', async () => {
    const calls = [];
    const client = { get: async (key) => (calls.push(['get', key]), null), incr: async (key) => (calls.push(['incr', key]), 1) };

    const real = createCache({ client });
    await real.getVersion();
    await real.incrVersion();
    expect(real.prefix).toBe('rozgar:jobs');

    const custom = createCache({ client, prefix: 'rozgar:test-abc:jobs' });
    await custom.getVersion();
    await custom.incrVersion();
    expect(custom.prefix).toBe('rozgar:test-abc:jobs');

    expect(calls).toEqual([
      ['get', 'rozgar:jobs:version'],
      ['incr', 'rozgar:jobs:version'],
      ['get', 'rozgar:test-abc:jobs:version'],
      ['incr', 'rozgar:test-abc:jobs:version'],
    ]);
  });
});
