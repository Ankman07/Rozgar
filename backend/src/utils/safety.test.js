import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { assertSafeToRun, isMainModule } from './safety.js';

const opts = { scriptName: 'test-script' };
const GOOD = 'mongodb://localhost:27017/rozgar_dev';

let savedFlag;
beforeEach(() => {
  savedFlag = process.env.ALLOW_DESTRUCTIVE_SCRIPTS;
  process.env.ALLOW_DESTRUCTIVE_SCRIPTS = 'true';
});
afterEach(() => {
  if (savedFlag === undefined) delete process.env.ALLOW_DESTRUCTIVE_SCRIPTS;
  else process.env.ALLOW_DESTRUCTIVE_SCRIPTS = savedFlag;
});

test('allows a local _dev database when the flag is set', () => {
  assert.doesNotThrow(() => assertSafeToRun(GOOD, opts));
});

test('allows a local _test database, 127.0.0.1 and ::1', () => {
  assert.doesNotThrow(() => assertSafeToRun('mongodb://localhost:27017/rozgar_test', opts));
  assert.doesNotThrow(() => assertSafeToRun('mongodb://127.0.0.1:27017/rozgar_dev', opts));
  assert.doesNotThrow(() => assertSafeToRun('mongodb://[::1]:27017/rozgar_dev', opts));
});

test('refuses when the flag is unset', () => {
  delete process.env.ALLOW_DESTRUCTIVE_SCRIPTS;
  assert.throws(() => assertSafeToRun(GOOD, opts), /ALLOW_DESTRUCTIVE_SCRIPTS/);
});

test('refuses when the flag is not exactly "true"', () => {
  process.env.ALLOW_DESTRUCTIVE_SCRIPTS = '1';
  assert.throws(() => assertSafeToRun(GOOD, opts), /ALLOW_DESTRUCTIVE_SCRIPTS/);
});

test('refuses a mongodb+srv:// URI', () => {
  assert.throws(() => assertSafeToRun('mongodb+srv://localhost/rozgar_dev', opts), /srv/);
});

test('refuses a remote host', () => {
  assert.throws(() => assertSafeToRun('mongodb://db.example.com/rozgar_dev', opts), /host/);
});

test('refuses a database name that does not end in _dev or _test', () => {
  assert.throws(() => assertSafeToRun('mongodb://localhost:27017/rozgar', opts), /_dev or _test/);
});

test('refuses a URI with no database name', () => {
  assert.throws(() => assertSafeToRun('mongodb://localhost:27017', opts), /no database name/);
  assert.throws(() => assertSafeToRun('mongodb://localhost:27017/', opts), /no database name/);
});

test('refuses a tricky host such as localhost.evil.com', () => {
  assert.throws(() => assertSafeToRun('mongodb://localhost.evil.com/rozgar_dev', opts), /host/);
});

test('refuses a host hidden in the credentials part', () => {
  assert.throws(() => assertSafeToRun('mongodb://localhost@db.example.com/rozgar_dev', opts), /host/);
});

test('refuses a missing or unparseable URI', () => {
  assert.throws(() => assertSafeToRun(undefined, opts), /no MongoDB URI/);
  assert.throws(() => assertSafeToRun('not a uri', opts), /parsed/);
});

test('the error message names the script', () => {
  assert.throws(() => assertSafeToRun('mongodb://db.example.com/rozgar_dev', opts), /test-script/);
});

test('isMainModule is true only for the file that was run directly', () => {
  assert.equal(isMainModule(pathToFileURL(process.argv[1]).href), true);
  assert.equal(isMainModule('file:///somewhere/else.js'), false);
});
