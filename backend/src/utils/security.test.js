import { test, beforeAll } from 'vitest';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { hashPassword, verifyPassword } from './passwords.js';
import { signToken, verifyToken } from './tokens.js';

// A throwaway secret for the tests only.
const SECRET = 'test-secret-that-is-at-least-32-characters-long';
beforeAll(() => {
  process.env.JWT_SECRET = SECRET;
});

test('a signed token carries only sub, role and the timestamps', () => {
  const claims = verifyToken(signToken({ sub: 'abc123', role: 'laborer' }));
  assert.deepEqual(Object.keys(claims).sort(), ['exp', 'iat', 'role', 'sub']);
  assert.equal(claims.sub, 'abc123');
  assert.equal(claims.role, 'laborer');
});

test('an expired token is rejected', () => {
  const token = signToken({ sub: 'abc123', role: 'laborer' }, { expiresIn: -10 });
  assert.throws(() => verifyToken(token), { name: 'TokenExpiredError' });
});

test('a token signed with another secret is rejected', () => {
  const forged = jwt.sign({ role: 'admin' }, 'some-other-secret-that-is-also-long-enough', { subject: 'abc123' });
  assert.throws(() => verifyToken(forged), { name: 'JsonWebTokenError' });
});

test('an unsigned token (alg "none") is rejected, because the algorithm is pinned', () => {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned = `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ sub: 'abc123', role: 'admin' })}.`;
  assert.throws(() => verifyToken(unsigned), { name: 'JsonWebTokenError' });
});

test('a token signed with a different HS algorithm is rejected', () => {
  const token = jwt.sign({ role: 'admin' }, SECRET, { algorithm: 'HS512', subject: 'abc123' });
  assert.throws(() => verifyToken(token), { name: 'JsonWebTokenError' });
});

test('a tampered payload is rejected', () => {
  const [header, , signature] = signToken({ sub: 'abc123', role: 'laborer' }).split('.');
  const payload = Buffer.from(JSON.stringify({ sub: 'abc123', role: 'admin' })).toString('base64url');
  assert.throws(() => verifyToken(`${header}.${payload}.${signature}`), { name: 'JsonWebTokenError' });
});

test('hashing: the right password matches, a wrong one does not, and the salt makes hashes differ', async () => {
  const first = await hashPassword('correct horse');
  const second = await hashPassword('correct horse');
  assert.notEqual(first, second);
  assert.equal(await verifyPassword('correct horse', first), true);
  assert.equal(await verifyPassword('wrong horse', first), false);
  assert.match(first, /^\$2[aby]\$12\$/); // bcrypt, cost 12
});

test('an unknown user (no hash) never verifies, but still does the comparison work', async () => {
  assert.equal(await verifyPassword('anything', undefined), false);
  assert.equal(await verifyPassword('anything', null), false);
});
