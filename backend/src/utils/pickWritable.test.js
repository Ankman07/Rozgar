import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickWritable } from './pickWritable.js';

test('keeps allowed fields and drops everything else', () => {
  const body = { title: 'Plumber', status: 'closed', postedBy: 'someone-else', hacker: true };
  assert.deepEqual(pickWritable(body, ['title', 'status']), { title: 'Plumber', status: 'closed' });
});

test('a field that is allowed but missing from the body is simply absent', () => {
  assert.deepEqual(pickWritable({ title: 'x' }, ['title', 'location']), { title: 'x' });
});

test('plain values are kept: strings, numbers and booleans', () => {
  assert.deepEqual(pickWritable({ a: 'x', b: 0, c: false }, ['a', 'b', 'c']), { a: 'x', b: 0, c: false });
});

test('nested objects, arrays and null are ignored, which blocks query operators', () => {
  const body = { title: { $ne: null }, skills: ['a', 'b'], location: null, payScale: '800' };
  assert.deepEqual(pickWritable(body, ['title', 'skills', 'location', 'payScale']), { payScale: '800' });
});

test('__proto__ keys in a JSON body are ignored and do not pollute anything', () => {
  const body = JSON.parse('{"__proto__": {"role": "admin"}, "constructor": {"x": 1}, "title": "ok"}');
  const picked = pickWritable(body, ['title']);
  assert.deepEqual(picked, { title: 'ok' });
  assert.equal(Object.getPrototypeOf(picked), Object.prototype);
  assert.equal({}.role, undefined);
});

test('a missing or non-object body gives an empty result', () => {
  assert.deepEqual(pickWritable(undefined, ['a']), {});
  assert.deepEqual(pickWritable(null, ['a']), {});
  assert.deepEqual(pickWritable('text', ['a']), {});
});

test('inherited properties are not picked up', () => {
  const body = Object.create({ title: 'inherited' });
  assert.deepEqual(pickWritable(body, ['title']), {});
});
