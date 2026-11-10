import { pathToFileURL } from 'node:url';

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];

// Throws unless it is safe to run a destructive script (seed, reset, wipe, drop)
// against this database. Every check must pass.
export const assertSafeToRun = (mongoUri, { scriptName = 'unknown script' } = {}) => {
  const refuse = (reason) => {
    throw new Error(`Refusing to run ${scriptName}: ${reason}`);
  };

  if (process.env.ALLOW_DESTRUCTIVE_SCRIPTS !== 'true') {
    refuse('ALLOW_DESTRUCTIVE_SCRIPTS is not set to "true".');
  }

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

// True only when the file is run directly (node file.js), not when it is imported.
export const isMainModule = (importMetaUrl) =>
  Boolean(process.argv[1]) && importMetaUrl === pathToFileURL(process.argv[1]).href;
