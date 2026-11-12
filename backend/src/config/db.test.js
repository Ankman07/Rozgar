import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { autoIndexEnabled } from './db.js';

const saved = process.env.MONGOOSE_AUTO_INDEX;
afterEach(() => {
  if (saved === undefined) delete process.env.MONGOOSE_AUTO_INDEX;
  else process.env.MONGOOSE_AUTO_INDEX = saved;
});

test('autoIndex is on by default', () => {
  delete process.env.MONGOOSE_AUTO_INDEX;
  assert.equal(autoIndexEnabled(), true);
});

test('MONGOOSE_AUTO_INDEX=false turns it off, and only that exact value does', () => {
  process.env.MONGOOSE_AUTO_INDEX = 'false';
  assert.equal(autoIndexEnabled(), false);
  for (const other of ['true', '0', 'no', '']) {
    process.env.MONGOOSE_AUTO_INDEX = other;
    assert.equal(autoIndexEnabled(), true, `value ${JSON.stringify(other)}`);
  }
});
