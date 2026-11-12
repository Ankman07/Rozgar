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

test('null and query operators are ignored', () => {
  const body = { title: { $ne: null }, location: null, description: { $gt: 1 }, status: 'open' };
  assert.deepEqual(pickWritable(body, ['title', 'location', 'description', 'status']), { status: 'open' });
});

test('an array of plain values is kept, but an array holding objects is not', () => {
  assert.deepEqual(pickWritable({ skills: ['welding', 'masonry'] }, ['skills']), { skills: ['welding', 'masonry'] });
  assert.deepEqual(pickWritable({ skills: [{ $ne: 1 }] }, ['skills']), {});
  assert.deepEqual(pickWritable({ skills: [['nested']] }, ['skills']), {});
});

test('a one-level object of plain values is kept (for example pay)', () => {
  const pay = { min: 500, max: 800, period: 'day' };
  assert.deepEqual(pickWritable({ pay }, ['pay']), { pay });
});

test('an object with an operator key, a dotted key, a forbidden key or a deeper object is dropped', () => {
  assert.deepEqual(pickWritable({ pay: { $set: 1 } }, ['pay']), {});
  assert.deepEqual(pickWritable({ pay: { 'a.b': 1 } }, ['pay']), {});
  assert.deepEqual(pickWritable({ pay: JSON.parse('{"__proto__": 1}') }, ['pay']), {});
  assert.deepEqual(pickWritable({ pay: { min: { $gt: 0 } } }, ['pay']), {});
  assert.deepEqual(pickWritable({ pay: { min: { deeper: { x: 1 } } } }, ['pay']), {});
});

test('a class instance or a Date is not a plain object', () => {
  assert.deepEqual(pickWritable({ pay: new Date() }, ['pay']), {});
  assert.deepEqual(pickWritable({ pay: new Map() }, ['pay']), {});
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
