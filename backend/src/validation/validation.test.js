import { test } from 'vitest';
import assert from 'node:assert/strict';
import { aadhaarSchema, panSchema, passwordSchema } from './fields.js';
import {
  applicationCreateSchema,
  applicationStatusSchema,
  contractorUpdateSchema,
  jobUpdateSchema,
  laborerUpdateSchema,
  loginSchema,
  registerSchema,
} from './schemas.js';
import { validate } from '../middleware/validate.js';

const ok = (schema, value) => schema.safeParse(value).success;

test('aadhaar accepts exactly 12 digits', () => {
  assert.equal(ok(aadhaarSchema, '123456789012'), true);
  assert.equal(ok(aadhaarSchema, ' 123456789012 '), true); // surrounding spaces are trimmed
});

test('aadhaar rejects bad input', () => {
  for (const bad of ['12345678901', '1234567890123', '12345678901a', '1234 5678 9012', '1234-5678-9012', '', 'abcdefghijkl', 123456789012]) {
    assert.equal(ok(aadhaarSchema, bad), false, `should reject ${JSON.stringify(bad)}`);
  }
});

test('PAN accepts the format AAAAA9999A', () => {
  assert.equal(ok(panSchema, 'ABCDE1234F'), true);
});

test('PAN ignores letter case: it is accepted and uppercased', () => {
  assert.equal(panSchema.parse(' abcde1234f '), 'ABCDE1234F');
});

test('PAN rejects bad input', () => {
  for (const bad of ['abcde12345', 'ABCDE12345', 'ABCD1234EF', 'ABCDE1234', 'ABCDE1234FG', 'ABCDE 1234F', '', '1234567890']) {
    assert.equal(ok(panSchema, bad), false, `should reject ${JSON.stringify(bad)}`);
  }
});

test('password must be 8 to 72 bytes', () => {
  assert.equal(ok(passwordSchema, 'a'.repeat(8)), true);
  assert.equal(ok(passwordSchema, 'a'.repeat(72)), true);
  assert.equal(ok(passwordSchema, 'a'.repeat(7)), false);
  assert.equal(ok(passwordSchema, 'a'.repeat(73)), false);
  assert.equal(ok(passwordSchema, ''), false);
  assert.equal(ok(passwordSchema, undefined), false);
});

test('the password limit counts bytes, not characters', () => {
  assert.equal(ok(passwordSchema, 'é'.repeat(36)), true); // 36 characters, 72 bytes
  assert.equal(ok(passwordSchema, 'é'.repeat(37)), false); // 37 characters, 74 bytes
});

const laborerRegistration = (profile = {}) => ({
  email: 'Ravi@Example.com ',
  password: 'correct horse',
  role: 'laborer',
  profile: { name: 'Ravi', currentLocation: 'Pune', ...profile },
});

test('register: a laborer is accepted and only the last 4 Aadhaar digits survive', () => {
  const result = registerSchema.safeParse(laborerRegistration({ aadhaar: '123456789012' }));
  assert.equal(result.success, true);
  assert.equal(result.data.email, 'ravi@example.com'); // trimmed and lowercased
  assert.equal(result.data.profile.aadhaarLast4, '9012');
  assert.equal('aadhaar' in result.data.profile, false);
});

test('register: blank optional fields from a form are treated as not provided', () => {
  const result = registerSchema.safeParse(laborerRegistration({ aadhaar: '', age: '', gender: '', education: '' }));
  assert.equal(result.success, true);
  assert.equal(result.data.profile.aadhaarLast4, undefined);
  assert.equal(result.data.profile.age, undefined);
});

test('register: age typed in a form as text is accepted as a number', () => {
  const result = registerSchema.safeParse(laborerRegistration({ age: '25' }));
  assert.equal(result.data.profile.age, 25);
});

test('register: a contractor is accepted, with a valid PAN', () => {
  const result = registerSchema.safeParse({
    email: 'acme@example.com',
    password: 'correct horse',
    role: 'contractor',
    profile: { companyName: 'Acme', businessType: 'Construction', contactDetails: 'acme@example.com', pan: 'ABCDE1234F' },
  });
  assert.equal(result.success, true);
});

test('register: role admin is refused', () => {
  const result = registerSchema.safeParse({ ...laborerRegistration(), role: 'admin' });
  assert.equal(result.success, false);
  assert.equal(result.error.issues[0].path[0], 'role');
});

test('register: errors point at the nested field', () => {
  const bad = registerSchema.safeParse({
    email: 'acme@example.com',
    password: 'correct horse',
    role: 'contractor',
    profile: { companyName: 'Acme', businessType: 'Construction', contactDetails: 'x', pan: 'not-a-pan' },
  });
  assert.equal(bad.success, false);
  assert.deepEqual(bad.error.issues.map((issue) => issue.path.join('.')), ['profile.pan']);

  const weak = registerSchema.safeParse(laborerRegistration({ aadhaar: '123' }));
  assert.deepEqual(weak.error.issues.map((issue) => issue.path.join('.')), ['profile.aadhaar']);
});

test('register: a short password and a bad email are both reported', () => {
  const result = registerSchema.safeParse({ ...laborerRegistration(), email: 'nope', password: 'short' });
  const fields = result.error.issues.map((issue) => issue.path.join('.')).sort();
  assert.deepEqual(fields, ['email', 'password']);
});

test('login needs an email and a password but applies no password rules', () => {
  assert.equal(ok(loginSchema, { email: 'a@b.co', password: 'x' }), true);
  assert.equal(ok(loginSchema, { email: 'a@b.co' }), false);
  assert.equal(ok(loginSchema, { password: 'x' }), false);
});

test('job update accepts a subset and rejects an empty body or a bad status', () => {
  assert.equal(ok(jobUpdateSchema, { status: 'closed' }), true);
  assert.equal(ok(jobUpdateSchema, {}), false);
  assert.equal(ok(jobUpdateSchema, { status: 'banana' }), false);
});

test('job update drops fields it does not know, including postedBy', () => {
  const result = jobUpdateSchema.safeParse({ status: 'closed', postedBy: 'someone-else', hacker: true });
  assert.deepEqual(result.data, { status: 'closed' });
});

test('application status only allows accepted or rejected', () => {
  assert.equal(ok(applicationStatusSchema, { status: 'accepted' }), true);
  assert.equal(ok(applicationStatusSchema, { status: 'rejected' }), true);
  assert.equal(ok(applicationStatusSchema, { status: 'pending' }), false);
  assert.equal(ok(applicationStatusSchema, {}), false);
});

test('application create keeps only the message and caps its length', () => {
  const result = applicationCreateSchema.safeParse({ message: 'hello', laborer: 'someone-else' });
  assert.deepEqual(result.data, { message: 'hello' });
  assert.equal(ok(applicationCreateSchema, { message: 'x'.repeat(501) }), false);
});

test('profile updates validate formats and need at least one field', () => {
  assert.equal(ok(contractorUpdateSchema, { pan: 'bad' }), false);
  assert.equal(ok(contractorUpdateSchema, { pan: 'ABCDE1234F' }), true);
  assert.equal(ok(laborerUpdateSchema, {}), false);
  assert.deepEqual(laborerUpdateSchema.safeParse({ aadhaar: '123456789012' }).data, { aadhaarLast4: '9012' });
});

test('validate() answers 400 with a field list, and passes parsed data on success', () => {
  const run = (body) => {
    const res = { statusCode: 200, body: undefined, status(code) { this.statusCode = code; return this; }, json(data) { this.body = data; return this; } };
    const req = { body };
    let called = false;
    validate(applicationStatusSchema)(req, res, () => { called = true; });
    return { req, res, called };
  };

  const bad = run({ status: 'banana' });
  assert.equal(bad.called, false);
  assert.equal(bad.res.statusCode, 400);
  assert.equal(bad.res.body.error, 'Validation failed');
  assert.equal(bad.res.body.details[0].field, 'status');

  const good = run({ status: 'accepted', extra: 1 });
  assert.equal(good.called, true);
  assert.deepEqual(good.req.body, { status: 'accepted' });
});
