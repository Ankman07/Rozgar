import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTurnstileConfig, DEFAULT_VERIFY_URL, isTestSecret, TEST_SECRETS } from './turnstile.js';

// A made-up value that is not one of the published test secrets.
const REAL_LOOKING = ['0x4AAAAAAA', 'fakefakefakefakefake'].join('');

test('the defaults: localhost, 3 s, Cloudflare\'s address, checks off for a test secret', () => {
  const config = buildTurnstileConfig({ TURNSTILE_SECRET_KEY: TEST_SECRETS.alwaysPass });
  assert.deepEqual(config.allowedHostnames, ['localhost']);
  assert.equal(config.timeoutMs, 3000);
  assert.equal(config.verifyUrl, DEFAULT_VERIFY_URL);
  assert.equal(config.enforceAction, false);
  assert.equal(config.enforceHostname, false);
});

test('the action and hostname checks switch on with a secret that is not a test secret', () => {
  const config = buildTurnstileConfig({ TURNSTILE_SECRET_KEY: REAL_LOOKING, NODE_ENV: 'production', TURNSTILE_ALLOWED_HOSTNAMES: 'Example.com, www.example.com' });
  assert.equal(config.enforceAction, true);
  assert.equal(config.enforceHostname, true);
  assert.deepEqual(config.allowedHostnames, ['example.com', 'www.example.com']);
});

test('a missing or blank secret is refused in every environment', () => {
  assert.throws(() => buildTurnstileConfig({}), /TURNSTILE_SECRET_KEY is not set/);
  assert.throws(() => buildTurnstileConfig({ TURNSTILE_SECRET_KEY: '   ' }), /not set/);
  assert.throws(() => buildTurnstileConfig({ NODE_ENV: 'production' }), /not set/);
});

test('each of the three test secrets is refused in production and accepted otherwise', () => {
  for (const secret of Object.values(TEST_SECRETS)) {
    assert.ok(isTestSecret(secret));
    assert.throws(() => buildTurnstileConfig({ NODE_ENV: 'production', TURNSTILE_SECRET_KEY: secret }), /published test secrets/);
    assert.doesNotThrow(() => buildTurnstileConfig({ NODE_ENV: 'development', TURNSTILE_SECRET_KEY: secret }));
  }
  assert.equal(isTestSecret(REAL_LOOKING), false);
});

test('the error messages never contain the secret', () => {
  for (const env of [{ NODE_ENV: 'production', TURNSTILE_SECRET_KEY: TEST_SECRETS.alwaysFail }, { TURNSTILE_SECRET_KEY: REAL_LOOKING, TURNSTILE_TIMEOUT_MS: 'abc' }]) {
    assert.throws(
      () => buildTurnstileConfig(env),
      (err) => !err.message.includes(env.TURNSTILE_SECRET_KEY)
    );
  }
});

test('hostnames: an empty list is refused', () => {
  assert.throws(() => buildTurnstileConfig({ TURNSTILE_SECRET_KEY: TEST_SECRETS.alwaysPass, TURNSTILE_ALLOWED_HOSTNAMES: ' , ' }), /TURNSTILE_ALLOWED_HOSTNAMES is empty/);
});

test('timeout: whole milliseconds between 100 and 10000', () => {
  const base = { TURNSTILE_SECRET_KEY: TEST_SECRETS.alwaysPass };
  assert.equal(buildTurnstileConfig({ ...base, TURNSTILE_TIMEOUT_MS: '1500' }).timeoutMs, 1500);
  for (const bad of ['abc', '0', '99', '10001', '2.5', '-1']) {
    assert.throws(() => buildTurnstileConfig({ ...base, TURNSTILE_TIMEOUT_MS: bad }), /TURNSTILE_TIMEOUT_MS/, bad);
  }
});

test('the verify URL can be changed outside production only', () => {
  const base = { TURNSTILE_SECRET_KEY: TEST_SECRETS.alwaysPass, TURNSTILE_VERIFY_URL: 'http://localhost:9/siteverify' };
  assert.equal(buildTurnstileConfig(base).verifyUrl, 'http://localhost:9/siteverify');
  assert.throws(() => buildTurnstileConfig({ ...base, NODE_ENV: 'production', TURNSTILE_SECRET_KEY: REAL_LOOKING }), /must not be set in production/);
  assert.throws(() => buildTurnstileConfig({ ...base, TURNSTILE_VERIFY_URL: 'ftp://x' }), /not a valid http\(s\) URL/);
  assert.throws(() => buildTurnstileConfig({ ...base, TURNSTILE_VERIFY_URL: 'nonsense' }), /not a valid http\(s\) URL/);
});
