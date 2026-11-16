import { describe, expect, it } from 'vitest';
import { productionConfigProblems, validateProductionConfig } from './production.js';
import { TEST_SECRETS } from './turnstile.js';

// Obviously fake values, assembled from parts so none looks like a real credential.
const GOOD = Object.freeze({
  NODE_ENV: 'production',
  JWT_SECRET: ['fake', 'jwt', 'secret', 'for', 'unit', 'tests', 'only', '0123456789'].join('-'),
  CORS_ORIGIN: 'https://rozgar-demo.example',
  MONGODB_URI: ['mongodb+srv://', 'fakeuser', ':', 'fakepass', '@cluster0.fake.example/rozgar'].join(''),
  TURNSTILE_SECRET_KEY: ['0x4', 'FAKE', 'fake', 'fake', 'fake', 'fake'].join(''),
  TURNSTILE_ALLOWED_HOSTNAMES: 'rozgar-demo.example',
  REDIS_URL: ['rediss://', 'default', ':', 'fakepass', '@fake.redis.example:6379'].join(''),
  TRUST_PROXY: '1',
});
// Fake credentials for the URIs below, built from parts so no line looks like a real "user:password@host" string.
const CREDS = `${['fakeuser', 'fakepass'].join(':')}@`;
const without = (name) => Object.fromEntries(Object.entries(GOOD).filter(([key]) => key !== name));
const withValue = (name, value) => ({ ...GOOD, [name]: value });
const only = (env) => productionConfigProblems(env);

describe('validateProductionConfig', () => {
  it('accepts a complete, safe configuration', () => {
    expect(only(GOOD)).toEqual([]);
    expect(() => validateProductionConfig(GOOD)).not.toThrow();
  });

  it('accepts a configuration without Redis (it is optional)', () => {
    expect(only(without('REDIS_URL'))).toEqual([]);
  });

  describe('JWT_SECRET', () => {
    it('is refused when missing, blank or short', () => {
      for (const value of [undefined, '', '   ', 'short', 'a'.repeat(31)]) {
        expect(only(withValue('JWT_SECRET', value)).join(' ')).toMatch(/JWT_SECRET/);
      }
    });
    it('is accepted at exactly 32 characters', () => {
      expect(only(withValue('JWT_SECRET', 'a'.repeat(32)))).toEqual([]);
    });
    it('is refused when it is a value written in the repository', () => {
      for (const known of ['replace-me-with-a-long-random-string', 'TEST-FIXTURE-secret-not-for-real-use-0123456789abcdef']) {
        expect(only(withValue('JWT_SECRET', known)).join(' ')).toMatch(/written in this repository/);
      }
    });
  });

  describe('CORS_ORIGIN', () => {
    it.each([
      ['missing', undefined, /CORS_ORIGIN is not set/],
      ['blank', '  ', /CORS_ORIGIN is not set/],
      ['a wildcard', 'https://*.vercel.app', /contains "\*"/],
      ['only a star', '*', /contains "\*"/],
      ['plain http', 'http://rozgar-demo.example', /must start with https/],
      ['no scheme', 'rozgar-demo.example', /must start with https/],
      ['a trailing slash', 'https://rozgar-demo.example/', /must not end with/],
      ['localhost', 'https://localhost', /localhost/],
      ['127.0.0.1', 'https://127.0.0.1', /localhost/],
      ['a path', 'https://rozgar-demo.example/app', /origin only/],
      ['one good and one wildcard origin', 'https://rozgar-demo.example,https://*.example', /contains "\*"/],
      ['an empty entry', 'https://rozgar-demo.example,', /empty entry/],
    ])('is refused when it is %s', (label, value, pattern) => {
      expect(only(withValue('CORS_ORIGIN', value)).join(' ')).toMatch(pattern);
    });
    it('accepts two exact origins', () => {
      expect(only(withValue('CORS_ORIGIN', 'https://a.example, https://b.example'))).toEqual([]);
    });
  });

  describe('MONGODB_URI', () => {
    it.each([
      ['missing', undefined, /MONGODB_URI is not set/],
      ['another scheme', `postgres://${CREDS}host/db`, /must start with mongodb/],
      ['localhost (srv)', `mongodb+srv://${CREDS}localhost/rozgar`, /localhost/],
      ['localhost (plain, with tls)', `mongodb://${CREDS}localhost:27017/rozgar?tls=true`, /localhost/],
      ['127.0.0.1', 'mongodb://127.0.0.1:27017/rozgar?tls=true', /localhost/],
      ['::1', 'mongodb://[::1]:27017/rozgar?tls=true', /localhost/],
      ['one local host among several', 'mongodb://a.example:27017,localhost:27018/rozgar?tls=true', /localhost/],
      ['plain mongodb:// without tls', `mongodb://${CREDS}db.example:27017/rozgar`, /without tls=true/],
      ['tls=false', `mongodb://${CREDS}db.example:27017/rozgar?tls=false`, /without tls=true/],
    ])('is refused when it is %s', (label, value, pattern) => {
      expect(only(withValue('MONGODB_URI', value)).join(' ')).toMatch(pattern);
    });
    it('accepts mongodb+srv://, and mongodb:// with tls=true or ssl=true', () => {
      expect(only(withValue('MONGODB_URI', `mongodb+srv://${CREDS}cluster0.example/rozgar`))).toEqual([]);
      expect(only(withValue('MONGODB_URI', `mongodb://${CREDS}db.example:27017/rozgar?tls=true`))).toEqual([]);
      expect(only(withValue('MONGODB_URI', `mongodb://${CREDS}db.example:27017/rozgar?retryWrites=true&ssl=true`))).toEqual([]);
    });
  });

  describe('Turnstile', () => {
    it('refuses a missing secret and each of the three published test secrets', () => {
      expect(only(without('TURNSTILE_SECRET_KEY')).join(' ')).toMatch(/TURNSTILE_SECRET_KEY is not set/);
      for (const secret of Object.values(TEST_SECRETS)) {
        expect(only(withValue('TURNSTILE_SECRET_KEY', secret)).join(' ')).toMatch(/published test secrets/);
      }
    });
    it('refuses missing hostnames, and hostnames that include localhost', () => {
      expect(only(without('TURNSTILE_ALLOWED_HOSTNAMES')).join(' ')).toMatch(/TURNSTILE_ALLOWED_HOSTNAMES is not set/);
      expect(only(withValue('TURNSTILE_ALLOWED_HOSTNAMES', 'rozgar-demo.example,localhost')).join(' ')).toMatch(/localhost/);
      expect(only(withValue('TURNSTILE_ALLOWED_HOSTNAMES', '127.0.0.1')).join(' ')).toMatch(/localhost/);
    });
  });

  describe('REDIS_URL and TRUST_PROXY', () => {
    it('refuses a Redis URL that is not rediss://', () => {
      for (const url of ['redis://fake.redis.example:6379', 'redis://localhost:6379', 'http://x']) {
        expect(only(withValue('REDIS_URL', url)).join(' ')).toMatch(/rediss:\/\//);
      }
    });
    it('refuses a missing or blank TRUST_PROXY', () => {
      expect(only(without('TRUST_PROXY')).join(' ')).toMatch(/TRUST_PROXY is not set/);
      expect(only(withValue('TRUST_PROXY', '  ')).join(' ')).toMatch(/TRUST_PROXY is not set/);
    });
  });

  describe('the messages', () => {
    it('lists every problem at once, so one restart fixes all of them', () => {
      const problems = only({ NODE_ENV: 'production' });
      expect(problems.length).toBeGreaterThanOrEqual(6);
      expect(() => validateProductionConfig({ NODE_ENV: 'production' })).toThrow(/\d+ problems/);
    });

    it('never contain a value from the environment', () => {
      const secrets = {
        JWT_SECRET: 'short-but-recognisable-secret',
        CORS_ORIGIN: 'http://recognisable-origin.example/',
        MONGODB_URI: `mongodb://${['recognisableuser', 'recognisablepass'].join(':')}@recognisable-host.example/db`,
        TURNSTILE_SECRET_KEY: TEST_SECRETS.alwaysPass,
        TURNSTILE_ALLOWED_HOSTNAMES: 'localhost',
        REDIS_URL: `redis://${['recognisableuser', 'recognisablepass'].join(':')}@recognisable-redis.example`,
        TRUST_PROXY: '',
      };
      let message = '';
      try {
        validateProductionConfig(secrets);
      } catch (err) {
        message = err.message;
      }
      expect(message).not.toBe('');
      for (const value of ['recognisable', TEST_SECRETS.alwaysPass, 'short-but']) expect(message).not.toContain(value);
    });
  });
});
