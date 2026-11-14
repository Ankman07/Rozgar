import { pathToFileURL } from 'node:url';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];

// Parses a MongoDB URI and refuses anything that is not a plain mongodb:// URI on a local host.
// The host is compared exactly after parsing (never with includes), so "localhost.evil.com" is refused.
// `refuse(reason)` throws; this returns the parsed URL when the URI is acceptable.
const parseLocalUri = (mongoUri, refuse) => {
  if (typeof mongoUri !== 'string' || mongoUri === '') {
    refuse('no MongoDB URI was given.');
  }

  if (mongoUri.startsWith('mongodb+srv://')) {
    refuse('mongodb+srv:// URIs point to hosted clusters.');
  }

  let url;
  try {
    url = new URL(mongoUri);
  } catch {
    refuse('the MongoDB URI could not be parsed.');
  }

  if (url.protocol !== 'mongodb:') {
    refuse('the URI must start with mongodb://.');
  }

  // IPv6 hosts come back from URL wrapped in brackets, e.g. "[::1]".
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!LOCAL_HOSTS.includes(host)) {
    refuse('the host must be exactly localhost, 127.0.0.1 or ::1.');
  }

  return url;
};

const refuser = (scriptName) => (reason) => {
  throw new Error(`Refusing to run ${scriptName}: ${reason}`);
};

// Throws unless it is safe to run a destructive script (seed, reset, wipe, drop)
// against this database. Every check must pass.
export const assertSafeToRun = (mongoUri, { scriptName = 'unknown script' } = {}) => {
  const refuse = refuser(scriptName);

  if (process.env.ALLOW_DESTRUCTIVE_SCRIPTS !== 'true') {
    refuse('ALLOW_DESTRUCTIVE_SCRIPTS is not set to "true".');
  }

  const url = parseLocalUri(mongoUri, refuse);

  let dbName = '';
  try {
    dbName = decodeURIComponent(url.pathname.replace(/^\//, ''));
  } catch {
    refuse('the database name could not be decoded.');
  }
  if (dbName === '') {
    refuse('the URI has no database name.');
  }
  if (!dbName.endsWith('_dev') && !dbName.endsWith('_test')) {
    refuse('the database name must end with _dev or _test.');
  }
};

// For read-only scripts: refuses any host that is not local. It needs no flag and no _dev name, because it
// cannot change anything, but it still keeps a read-only script from being pointed at a remote database.
export const assertLocalHost = (mongoUri, { scriptName = 'unknown script' } = {}) => {
  parseLocalUri(mongoUri, refuser(scriptName));
};

// For scripts that send HTTP load (the benchmark): only a server on this machine, http:// or https://, host
// compared exactly. A load test aimed at someone else's server is an attack, not a benchmark.
export const assertLocalUrl = (url, { scriptName = 'unknown script' } = {}) => {
  const refuse = refuser(scriptName);

  if (typeof url !== 'string' || url === '') {
    refuse('no target URL was given.');
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    refuse('the target URL could not be parsed.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    refuse('the target URL must start with http:// or https://.');
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (!LOCAL_HOSTS.includes(host)) {
    refuse('the target host must be exactly localhost, 127.0.0.1 or ::1.');
  }
};

// For scripts that talk to Redis (the benchmark): only a local Redis, redis:// or rediss://, host compared exactly.
// A hosted Redis would hold real data and real rate limit counters, so scripts must never be pointed at one.
export const assertLocalRedisUrl = (redisUrl, { scriptName = 'unknown script' } = {}) => {
  const refuse = refuser(scriptName);

  if (typeof redisUrl !== 'string' || redisUrl === '') {
    refuse('no Redis URL was given.');
  }

  let url;
  try {
    url = new URL(redisUrl);
  } catch {
    refuse('the Redis URL could not be parsed.');
  }

  if (url.protocol !== 'redis:' && url.protocol !== 'rediss:') {
    refuse('the Redis URL must start with redis:// or rediss://.');
  }

  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!LOCAL_HOSTS.includes(host)) {
    refuse('the Redis host must be exactly localhost, 127.0.0.1 or ::1.');
  }
};

// True only when the file is run directly (node file.js), not when it is imported.
export const isMainModule = (importMetaUrl) =>
  Boolean(process.argv[1]) && importMetaUrl === pathToFileURL(process.argv[1]).href;
