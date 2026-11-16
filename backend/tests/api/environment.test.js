import mongoose from 'mongoose';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearDatabase } from '../helpers/db.js';
import { makeAccount } from '../helpers/factories.js';
import User from '../../src/models/User.js';

// These check the test environment itself: that it is isolated, and that its safety rails work.

describe('test environment', () => {
  const savedUri = process.env.TEST_MONGO_URI;
  beforeEach(async () => {
    await clearDatabase();
  });
  afterEach(() => {
    process.env.TEST_MONGO_URI = savedUri;
  });

  it('is connected to the in-memory server and the rozgar_test database, never to anything from the environment', () => {
    expect(mongoose.connection.name).toBe('rozgar_test');
    expect(['127.0.0.1', 'localhost']).toContain(mongoose.connection.host);
    // Whatever the shell had, the setup deleted it.
    expect(process.env.MONGODB_URI).toBeUndefined();
    expect(process.env.REDIS_URL).toBeUndefined();
  });

  it('uses the test values for secrets: a fixture JWT secret and Cloudflare\'s always-pass test secret', () => {
    expect(process.env.JWT_SECRET).toMatch(/^TEST-FIXTURE/);
    expect(process.env.JWT_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(process.env.TURNSTILE_SECRET_KEY).toBe('1x0000000000000000000000000000000AA');
  });

  it('built the unique index on User.email before the tests ran', async () => {
    const indexes = await User.collection.indexes();
    expect(indexes.find((index) => index.key.email === 1)).toMatchObject({ unique: true });
  });

  it('refuses to use the real network: fetch throws with a clear message', () => {
    expect(() => fetch('https://example.com')).toThrow(/tried to use the real fetch/);
  });

  it('clearDatabase empties the collections', async () => {
    await makeAccount('laborer');
    expect(await User.countDocuments()).toBe(1);
    await clearDatabase();
    expect(await User.countDocuments()).toBe(0);
  });

  it('clearDatabase refuses a remote host, a database that is not a _test or _dev one, and a missing flag', async () => {
    process.env.TEST_MONGO_URI = 'mongodb://db.example.com:27017/rozgar_test';
    await expect(clearDatabase()).rejects.toThrow(/exactly localhost/);

    process.env.TEST_MONGO_URI = 'mongodb://127.0.0.1:27017/rozgar_prod';
    await expect(clearDatabase()).rejects.toThrow(/_dev or _test/);

    process.env.TEST_MONGO_URI = savedUri;
    const flag = process.env.ALLOW_DESTRUCTIVE_SCRIPTS;
    delete process.env.ALLOW_DESTRUCTIVE_SCRIPTS;
    try {
      await expect(clearDatabase()).rejects.toThrow(/ALLOW_DESTRUCTIVE_SCRIPTS/);
    } finally {
      process.env.ALLOW_DESTRUCTIVE_SCRIPTS = flag;
    }
  });

  it('keeps data out of a second test: each test starts from an empty database', async () => {
    expect(await User.countDocuments()).toBe(0);
  });
});
