import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { requireTurnstile } from './requireTurnstile.js';
import { validate } from './validate.js';
import { loginSchema, registerSchema } from '../validation/schemas.js';

// Runs the middleware against a real Express app with a fake verifier, so status codes and bodies are the real ones.
const withApp = async (verify, run) => {
  const calls = { verify: [], handler: [] };
  const fakeVerify = async (args) => {
    calls.verify.push(args);
    return verify(args);
  };
  const app = express();
  app.use(express.json());
  app.post('/login', validate(loginSchema), requireTurnstile('login', { verify: fakeVerify }), (req, res) => {
    calls.handler.push(req.body);
    res.json({ ok: true });
  });
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${server.address().port}/login`;
  const post = (body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    await run({ post, calls });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
};

const credentials = { email: 'a@example.com', password: 'whatever' };

test('each verifier reason becomes the right status and code, and the handler is not called', async () => {
  const expected = {
    invalid: [400, 'captcha_failed'],
    expired_or_used: [400, 'captcha_failed'],
    action_mismatch: [400, 'captcha_failed'],
    hostname_mismatch: [400, 'captcha_failed'],
    missing: [400, 'captcha_required'],
    unavailable: [503, 'captcha_unavailable'],
    'something-new': [503, 'captcha_unavailable'], // an unknown reason fails closed
  };
  for (const [reason, [status, code]] of Object.entries(expected)) {
    await withApp(
      async () => ({ ok: false, reason }),
      async ({ post, calls }) => {
        const response = await post({ ...credentials, turnstileToken: 'tok' });
        assert.equal(response.status, status, reason);
        const body = await response.json();
        assert.equal(body.code, code, reason);
        assert.equal(typeof body.error, 'string');
        assert.equal(calls.handler.length, 0, `${reason}: the handler must not run`);
      }
    );
  }
});

test('on success the handler runs, and the token is no longer in the body', async () => {
  await withApp(
    async () => ({ ok: true }),
    async ({ post, calls }) => {
      const response = await post({ ...credentials, turnstileToken: 'tok' });
      assert.equal(response.status, 200);
      assert.equal(calls.handler.length, 1);
      assert.ok(!('turnstileToken' in calls.handler[0]));
      assert.deepEqual(calls.handler[0], credentials);
    }
  );
});

test('the verifier gets the token, the action of the route and the client address', async () => {
  await withApp(
    async () => ({ ok: true }),
    async ({ post, calls }) => {
      await post({ ...credentials, turnstileToken: 'tok-123' });
      assert.equal(calls.verify.length, 1);
      assert.equal(calls.verify[0].token, 'tok-123');
      assert.equal(calls.verify[0].expectedAction, 'login');
      assert.match(calls.verify[0].remoteIp, /127\.0\.0\.1/);
    }
  );
});

test('a missing, empty or blank token never reaches the verifier', async () => {
  await withApp(
    async () => ({ ok: true }),
    async ({ post, calls }) => {
      for (const extra of [{}, { turnstileToken: '' }, { turnstileToken: '   ' }]) {
        const response = await post({ ...credentials, ...extra });
        assert.equal(response.status, 400);
        assert.equal((await response.json()).code, 'captcha_required');
      }
      assert.equal(calls.verify.length, 0);
      assert.equal(calls.handler.length, 0);
    }
  );
});

test('a malformed body is refused by validation before the verifier is called', async () => {
  await withApp(
    async () => ({ ok: true }),
    async ({ post, calls }) => {
      const response = await post({ email: 'a@example.com', turnstileToken: 'tok' }); // no password
      assert.equal(response.status, 400);
      assert.equal((await response.json()).error, 'Validation failed');
      assert.equal(calls.verify.length, 0);
    }
  );
});

test('a token longer than 2048 characters is refused by validation, with no verifier call', async () => {
  await withApp(
    async () => ({ ok: true }),
    async ({ post, calls }) => {
      const response = await post({ ...credentials, turnstileToken: 'x'.repeat(3000) });
      assert.equal(response.status, 400);
      assert.equal(calls.verify.length, 0);
      assert.equal(calls.handler.length, 0);
    }
  );
});

test('a token that is not text is refused by validation', async () => {
  await withApp(
    async () => ({ ok: true }),
    async ({ post, calls }) => {
      for (const turnstileToken of [123, { a: 1 }, ['x'], true]) {
        const response = await post({ ...credentials, turnstileToken });
        assert.equal(response.status, 400);
      }
      assert.equal(calls.verify.length, 0);
    }
  );
});

test('a verifier that throws fails closed with 503', async () => {
  await withApp(
    async () => {
      throw new Error('boom');
    },
    async ({ post, calls }) => {
      const response = await post({ ...credentials, turnstileToken: 'tok' });
      assert.equal(response.status, 503);
      assert.equal((await response.json()).code, 'captcha_unavailable');
      assert.equal(calls.handler.length, 0);
    }
  );
});

test('the response never contains the token', async () => {
  await withApp(
    async () => ({ ok: false, reason: 'invalid' }),
    async ({ post }) => {
      const response = await post({ ...credentials, turnstileToken: 'secret-looking-token-value' });
      assert.ok(!(await response.text()).includes('secret-looking-token-value'));
    }
  );
});

test('both auth schemas keep the token through validation (unknown fields are dropped, this one is not)', () => {
  const login = loginSchema.safeParse({ ...credentials, turnstileToken: 'tok', extra: 'x' });
  assert.equal(login.success, true);
  assert.equal(login.data.turnstileToken, 'tok');
  assert.ok(!('extra' in login.data));

  const register = registerSchema.safeParse({
    email: 'new@example.com',
    password: 'correct horse',
    role: 'laborer',
    profile: { name: 'Ravi', currentLocation: 'Pune' },
    turnstileToken: 'tok',
  });
  assert.equal(register.success, true);
  assert.equal(register.data.turnstileToken, 'tok');
});
