import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createVerifyTurnstile, MAX_TOKEN_LENGTH } from './turnstile.js';

// Fake secret and token: never real values.
const SECRET = ['fake', 'secret', 'for', 'tests'].join('-');
const TOKEN = ['fake', 'token', 'for', 'tests'].join('.');

// A fake fetch that records its calls and answers with the given JSON.
const fakeFetch = (reply, { status = 200 } = {}) => {
  const calls = [];
  const fn = async (url, options) => {
    calls.push({ url, options });
    return { ok: status >= 200 && status < 300, status, json: async () => (typeof reply === 'function' ? reply() : reply) };
  };
  fn.calls = calls;
  return fn;
};

const build = (overrides = {}) => {
  const logged = [];
  const verify = createVerifyTurnstile({
    fetchFn: fakeFetch({ success: true, hostname: 'localhost', action: 'login', 'error-codes': [] }),
    secret: SECRET,
    allowedHostnames: ['localhost', 'example.com'],
    timeoutMs: 100,
    verifyUrl: 'https://cloudflare.invalid/siteverify',
    enforceAction: true,
    enforceHostname: true,
    warn: (message) => logged.push(message),
    ...overrides,
  });
  return { verify, logged };
};

test('a valid token for the right action and hostname is accepted', async () => {
  const fetchFn = fakeFetch({ success: true, hostname: 'localhost', action: 'login' });
  const { verify } = build({ fetchFn });
  assert.deepEqual(await verify({ token: TOKEN, remoteIp: '203.0.113.7', expectedAction: 'login' }), { ok: true });
  assert.equal(fetchFn.calls.length, 1);
});

test('the request to Cloudflare is a POST with the secret, the token and the address, and a signal', async () => {
  const fetchFn = fakeFetch({ success: true, hostname: 'localhost', action: 'login' });
  const { verify } = build({ fetchFn });
  await verify({ token: TOKEN, remoteIp: '203.0.113.7', expectedAction: 'login' });
  const { url, options } = fetchFn.calls[0];
  assert.equal(url, 'https://cloudflare.invalid/siteverify');
  assert.equal(options.method, 'POST');
  assert.equal(options.body.get('secret'), SECRET);
  assert.equal(options.body.get('response'), TOKEN);
  assert.equal(options.body.get('remoteip'), '203.0.113.7');
  assert.ok(options.signal instanceof AbortSignal);
});

test('no address is sent when none is given', async () => {
  const fetchFn = fakeFetch({ success: true, hostname: 'localhost', action: 'login' });
  const { verify } = build({ fetchFn });
  await verify({ token: TOKEN, expectedAction: 'login' });
  assert.equal(fetchFn.calls[0].options.body.has('remoteip'), false);
});

test('a missing token is "missing" and Cloudflare is not called', async () => {
  const fetchFn = fakeFetch({ success: true });
  const { verify } = build({ fetchFn });
  for (const token of [undefined, null, '', '   ', 42, {}]) {
    assert.deepEqual(await verify({ token, expectedAction: 'login' }), { ok: false, reason: 'missing' });
  }
  assert.deepEqual(await verify(), { ok: false, reason: 'missing' });
  assert.equal(fetchFn.calls.length, 0);
});

test('a token over 2048 characters is refused without calling Cloudflare', async () => {
  const fetchFn = fakeFetch({ success: true, hostname: 'localhost', action: 'login' });
  const { verify } = build({ fetchFn });
  assert.deepEqual(await verify({ token: 'x'.repeat(MAX_TOKEN_LENGTH), expectedAction: 'login' }), { ok: true }); // exactly at the limit: sent on
  assert.equal(fetchFn.calls.length, 1);
  assert.deepEqual(await verify({ token: 'x'.repeat(MAX_TOKEN_LENGTH + 1), expectedAction: 'login' }), { ok: false, reason: 'invalid' });
  assert.equal(fetchFn.calls.length, 1, 'the oversized token must not reach the network');
});

test('Cloudflare says the token is invalid', async () => {
  for (const code of ['invalid-input-response', 'bad-request']) {
    const { verify } = build({ fetchFn: fakeFetch({ success: false, 'error-codes': [code] }) });
    assert.deepEqual(await verify({ token: TOKEN, expectedAction: 'login' }), { ok: false, reason: 'invalid' }, code);
  }
});

test('Cloudflare says the token is missing', async () => {
  const { verify } = build({ fetchFn: fakeFetch({ success: false, 'error-codes': ['missing-input-response'] }) });
  assert.deepEqual(await verify({ token: TOKEN, expectedAction: 'login' }), { ok: false, reason: 'missing' });
});

test('timeout-or-duplicate means expired_or_used', async () => {
  const { verify } = build({ fetchFn: fakeFetch({ success: false, 'error-codes': ['timeout-or-duplicate'] }) });
  assert.deepEqual(await verify({ token: TOKEN, expectedAction: 'login' }), { ok: false, reason: 'expired_or_used' });
});

test('a rejected secret or an internal error is "unavailable": our problem, not the visitor\'s', async () => {
  for (const code of ['invalid-input-secret', 'missing-input-secret', 'internal-error', 'something-new']) {
    const { verify, logged } = build({ fetchFn: fakeFetch({ success: false, 'error-codes': [code] }) });
    assert.deepEqual(await verify({ token: TOKEN, expectedAction: 'login' }), { ok: false, reason: 'unavailable' }, code);
    // Documented codes are logged by name; a code nobody documented is logged as "unknown-code".
    assert.match(logged[0], code === 'something-new' ? /unknown-code/ : new RegExp(code));
  }
  const { verify } = build({ fetchFn: fakeFetch({ success: false }) });
  assert.equal((await verify({ token: TOKEN, expectedAction: 'login' })).reason, 'unavailable');
});

test('the action must match when the check is on', async () => {
  const { verify } = build({ fetchFn: fakeFetch({ success: true, hostname: 'localhost', action: 'register' }) });
  assert.deepEqual(await verify({ token: TOKEN, expectedAction: 'login' }), { ok: false, reason: 'action_mismatch' });
});

test('a reply with no action fails the action check when it is on', async () => {
  const { verify } = build({ fetchFn: fakeFetch({ success: true, hostname: 'localhost' }) });
  assert.equal((await verify({ token: TOKEN, expectedAction: 'login' })).reason, 'action_mismatch');
});

test('the hostname must be on the list when the check is on (case does not matter)', async () => {
  const wrong = build({ fetchFn: fakeFetch({ success: true, hostname: 'evil.example.net', action: 'login' }) });
  assert.deepEqual(await wrong.verify({ token: TOKEN, expectedAction: 'login' }), { ok: false, reason: 'hostname_mismatch' });
  const upper = build({ fetchFn: fakeFetch({ success: true, hostname: 'EXAMPLE.com', action: 'login' }) });
  assert.deepEqual(await upper.verify({ token: TOKEN, expectedAction: 'login' }), { ok: true });
  const none = build({ fetchFn: fakeFetch({ success: true, action: 'login' }) });
  assert.equal((await none.verify({ token: TOKEN, expectedAction: 'login' })).reason, 'hostname_mismatch');
});

test('with the checks off (a test secret) a dummy hostname and no action are accepted', async () => {
  const { verify } = build({ enforceAction: false, enforceHostname: false, fetchFn: fakeFetch({ success: true, hostname: 'example.com' }) });
  assert.deepEqual(await verify({ token: TOKEN, expectedAction: 'login' }), { ok: true });
});

test('a network error is "unavailable"', async () => {
  const { verify, logged } = build({
    fetchFn: async () => {
      throw new TypeError('fetch failed: connect ECONNREFUSED');
    },
  });
  assert.deepEqual(await verify({ token: TOKEN, expectedAction: 'login' }), { ok: false, reason: 'unavailable' });
  assert.match(logged[0], /TypeError/);
  assert.doesNotMatch(logged[0], /ECONNREFUSED/, 'only the error name is logged, not its message');
});

test('a fetch that never answers is cut off at the timeout, even if it ignores the abort signal', async () => {
  const { verify, logged } = build({ timeoutMs: 50, fetchFn: () => new Promise(() => {}) });
  const started = Date.now();
  assert.deepEqual(await verify({ token: TOKEN, expectedAction: 'login' }), { ok: false, reason: 'unavailable' });
  assert.ok(Date.now() - started < 1000, 'it must not wait for the fetch');
  assert.match(logged[0], /TimeoutError/);
});

test('the abort signal is fired when the timeout passes', async () => {
  let signal;
  const { verify } = build({
    timeoutMs: 50,
    fetchFn: (url, options) => {
      signal = options.signal;
      return new Promise(() => {});
    },
  });
  await verify({ token: TOKEN, expectedAction: 'login' });
  assert.equal(signal.aborted, true);
});

test('a body that never finishes arriving is also cut off', async () => {
  const { verify } = build({ timeoutMs: 50, fetchFn: async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) }) });
  assert.equal((await verify({ token: TOKEN, expectedAction: 'login' })).reason, 'unavailable');
});

test('HTTP 500 and other non-200 answers are "unavailable"', async () => {
  for (const status of [500, 502, 429, 403]) {
    const { verify, logged } = build({ fetchFn: fakeFetch({ success: true }, { status }) });
    assert.deepEqual(await verify({ token: TOKEN, expectedAction: 'login' }), { ok: false, reason: 'unavailable' }, String(status));
    assert.match(logged[0], new RegExp(`HTTP ${status}`));
  }
});

test('a body that is not JSON is "unavailable"', async () => {
  const { verify } = build({
    fetchFn: async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token < in JSON');
      },
    }),
  });
  assert.equal((await verify({ token: TOKEN, expectedAction: 'login' })).reason, 'unavailable');
});

test('JSON of the wrong shape is "unavailable", and never accepted', async () => {
  for (const reply of [null, 'ok', 7, [], {}, { success: 'true' }, { success: 1 }, { ok: true }]) {
    const { verify } = build({ fetchFn: fakeFetch(() => reply) });
    assert.deepEqual(await verify({ token: TOKEN, expectedAction: 'login' }), { ok: false, reason: 'unavailable' }, JSON.stringify(reply));
  }
});

test('the secret and the token never appear in anything logged', async () => {
  const replies = [
    { success: false, 'error-codes': ['internal-error', TOKEN, SECRET] },
    { success: false, 'error-codes': [`oops ${TOKEN}`] },
    { success: 'maybe' },
  ];
  const failures = [
    async () => {
      throw new Error(`could not send ${SECRET} and ${TOKEN}`);
    },
    () => new Promise(() => {}),
  ];
  const logged = [];
  for (const reply of replies) {
    const { verify } = build({ fetchFn: fakeFetch(reply), warn: (m) => logged.push(m) });
    await verify({ token: TOKEN, expectedAction: 'login' });
  }
  for (const fetchFn of failures) {
    const { verify } = build({ fetchFn, timeoutMs: 30, warn: (m) => logged.push(m) });
    await verify({ token: TOKEN, expectedAction: 'login' });
  }
  const { verify } = build({ fetchFn: fakeFetch({}, { status: 500 }), warn: (m) => logged.push(m) });
  await verify({ token: TOKEN, expectedAction: 'login' });

  assert.ok(logged.length >= 5, 'the cases above should each have logged something');
  for (const line of logged) {
    assert.ok(!line.includes(TOKEN), `token in log: ${line}`);
    assert.ok(!line.includes(SECRET), `secret in log: ${line}`);
  }
});

test('the result never carries the token or the secret either', async () => {
  const { verify } = build({ fetchFn: fakeFetch({ success: false, 'error-codes': ['invalid-input-response'] }) });
  const text = JSON.stringify(await verify({ token: TOKEN, expectedAction: 'login' }));
  assert.ok(!text.includes(TOKEN) && !text.includes(SECRET));
});
