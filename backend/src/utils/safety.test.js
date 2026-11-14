import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { assertLocalHost, assertLocalRedisUrl, assertLocalUrl, assertSafeToRun, isMainModule } from './safety.js';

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

// assertLocalHost is for read-only scripts: local hosts only, no flag and no _dev name needed.
test('assertLocalHost allows local hosts without the flag and with any database name', () => {
  delete process.env.ALLOW_DESTRUCTIVE_SCRIPTS;
  assert.doesNotThrow(() => assertLocalHost('mongodb://localhost:27017/rozgar_bench_dev', opts));
  assert.doesNotThrow(() => assertLocalHost('mongodb://127.0.0.1:27017/anything', opts));
  assert.doesNotThrow(() => assertLocalHost('mongodb://[::1]:27017/x', opts));
});

test('assertLocalHost refuses a remote host, a tricky host, srv, a bad scheme and a missing URI', () => {
  assert.throws(() => assertLocalHost('mongodb://db.example.com/x', opts), /host/);
  assert.throws(() => assertLocalHost('mongodb://localhost.evil.com/x', opts), /host/);
  assert.throws(() => assertLocalHost('mongodb://localhost@db.example.com/x', opts), /host/);
  assert.throws(() => assertLocalHost('mongodb+srv://localhost/x', opts), /srv/);
  assert.throws(() => assertLocalHost('http://localhost/x', opts), /mongodb:\/\//);
  assert.throws(() => assertLocalHost(undefined, opts), /no MongoDB URI/);
  assert.throws(() => assertLocalHost('not a uri', opts), /parsed/);
});

test('assertLocalHost names the script in its message', () => {
  assert.throws(() => assertLocalHost('mongodb://db.example.com/x', { scriptName: 'explainJobs' }), /explainJobs/);
});

// assertLocalUrl is for scripts that send HTTP load: this machine only.
test('assertLocalUrl allows this machine', () => {
  assert.doesNotThrow(() => assertLocalUrl('http://localhost:5100', opts));
  assert.doesNotThrow(() => assertLocalUrl('http://127.0.0.1:5100/api/jobs', opts));
  assert.doesNotThrow(() => assertLocalUrl('http://[::1]:5100', opts));
  assert.doesNotThrow(() => assertLocalUrl('https://localhost', opts));
});

test('assertLocalUrl refuses another machine, a tricky host and a bad scheme', () => {
  assert.throws(() => assertLocalUrl('http://example.com', opts), /target host/);
  assert.throws(() => assertLocalUrl('https://api.example.com/api/jobs', opts), /target host/);
  assert.throws(() => assertLocalUrl('http://localhost.evil.com', opts), /target host/);
  assert.throws(() => assertLocalUrl('http://localhost@example.com', opts), /target host/);
  assert.throws(() => assertLocalUrl('http://192.168.1.20:5000', opts), /target host/);
  assert.throws(() => assertLocalUrl('ftp://localhost', opts), /http:\/\//);
  assert.throws(() => assertLocalUrl(undefined, opts), /no target URL/);
  assert.throws(() => assertLocalUrl('not a url', opts), /parsed/);
});

// assertLocalRedisUrl is for scripts that use Redis: local hosts only.
// The URLs with a made-up password are assembled from parts, so no password-shaped text sits in this file.
const withPassword = (host) => ['rediss://default', ['fake', 'pw'].join('-'), host].join(':').replace(/:(?=[^:]*$)/, '@') + ':6380';
const FAKE_PASSWORD = ['fake', 'pw'].join('-');

test('assertLocalRedisUrl allows a local Redis, with or without a password or TLS', () => {
  assert.doesNotThrow(() => assertLocalRedisUrl('redis://localhost:6379', opts));
  assert.doesNotThrow(() => assertLocalRedisUrl('redis://127.0.0.1:6379/0', opts));
  assert.doesNotThrow(() => assertLocalRedisUrl('redis://[::1]:6379', opts));
  assert.doesNotThrow(() => assertLocalRedisUrl(withPassword('localhost'), opts));
});

test('assertLocalRedisUrl refuses a remote host, a tricky host and a bad scheme', () => {
  assert.throws(() => assertLocalRedisUrl('redis://cache.example.com:6379', opts), /Redis host/);
  assert.throws(() => assertLocalRedisUrl(withPassword('cache.example.com'), opts), /Redis host/);
  assert.throws(() => assertLocalRedisUrl('redis://localhost.evil.com:6379', opts), /Redis host/);
  assert.throws(() => assertLocalRedisUrl('redis://localhost@cache.example.com:6379', opts), /Redis host/);
  assert.throws(() => assertLocalRedisUrl('http://localhost:6379', opts), /redis:\/\//);
  assert.throws(() => assertLocalRedisUrl('mongodb://localhost:27017/x', opts), /redis:\/\//);
});

test('assertLocalRedisUrl refuses a missing or unparseable URL and names the script', () => {
  assert.throws(() => assertLocalRedisUrl(undefined, opts), /no Redis URL/);
  assert.throws(() => assertLocalRedisUrl('', opts), /no Redis URL/);
  assert.throws(() => assertLocalRedisUrl('not a url', opts), /parsed/);
  assert.throws(() => assertLocalRedisUrl('redis://cache.example.com', { scriptName: 'jobsList benchmark' }), /jobsList benchmark/);
});

test('assertLocalRedisUrl never puts the password in its message', () => {
  assert.throws(
    () => assertLocalRedisUrl(withPassword('cache.example.com'), opts),
    (err) => !err.message.includes(FAKE_PASSWORD)
  );
});
