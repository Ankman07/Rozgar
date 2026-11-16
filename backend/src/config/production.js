import { isTestSecret } from './turnstile.js';

// Values that are written down in this repository (the example file and the test setup). A server using one of them
// is running with a secret that anyone who reads the repository knows.
const KNOWN_JWT_VALUES = ['replace-me-with-a-long-random-string', 'TEST-FIXTURE-secret-not-for-real-use-0123456789abcdef'];

const LOCAL_NAMES = ['localhost', '127.0.0.1', '::1', '[::1]', '0.0.0.0'];

const hostOf = (text) => {
  try {
    return new URL(text).hostname.toLowerCase();
  } catch {
    return null;
  }
};

const isLocalHost = (host) => host !== null && (LOCAL_NAMES.includes(host) || host.endsWith('.localhost'));

// Checks the environment of a production server and returns a list of problems, each naming the variable and what
// is wrong. It never repeats a value: a message may end up in a log that more people can read than the secret.
// Pure (it only reads the `env` it is given), so every rule can be unit-tested.
export const productionConfigProblems = (env) => {
  const problems = [];
  const missing = (value) => value === undefined || String(value).trim() === '';

  // JWT_SECRET: signs every login token. A short or well-known value makes tokens forgeable.
  if (missing(env.JWT_SECRET)) problems.push('JWT_SECRET is not set.');
  else if (env.JWT_SECRET.length < 32) problems.push('JWT_SECRET is shorter than 32 characters.');
  else if (KNOWN_JWT_VALUES.includes(env.JWT_SECRET)) problems.push('JWT_SECRET is a value that is written in this repository (the example or the test value). Generate a new one.');

  // CORS_ORIGIN: the exact browser origin(s) allowed to call the API. A wildcard, a local address, plain http or a
  // trailing slash is either insecure or does not match what the browser sends, so it is refused.
  if (missing(env.CORS_ORIGIN)) problems.push('CORS_ORIGIN is not set. Set it to the exact origin of the frontend, for example https://your-app.example.');
  else {
    for (const origin of env.CORS_ORIGIN.split(',').map((part) => part.trim())) {
      if (origin === '') problems.push('CORS_ORIGIN has an empty entry.');
      else if (origin.includes('*')) problems.push('CORS_ORIGIN contains "*". A wildcard lets any site on that domain call the API from a visitor\'s browser. List the exact origin.');
      else if (!origin.startsWith('https://')) problems.push('CORS_ORIGIN must start with https://.');
      else if (origin.endsWith('/')) problems.push('CORS_ORIGIN must not end with "/": the browser sends the origin without one, so it would never match.');
      else if (isLocalHost(hostOf(origin))) problems.push('CORS_ORIGIN points at localhost or 127.0.0.1.');
      else if (new URL(origin).pathname !== '/' || /[?#]/.test(origin)) problems.push('CORS_ORIGIN must be an origin only (scheme and host), with no path, query or fragment.');
    }
  }

  // MONGODB_URI: must name a database that is not on this machine, and the connection must be encrypted.
  // The rule: mongodb+srv:// (which always uses TLS), or mongodb:// with tls=true (or ssl=true) in the options.
  if (missing(env.MONGODB_URI)) problems.push('MONGODB_URI is not set.');
  else {
    const uri = env.MONGODB_URI.trim();
    const isSrv = uri.startsWith('mongodb+srv://');
    const isPlain = uri.startsWith('mongodb://');
    if (!isSrv && !isPlain) problems.push('MONGODB_URI must start with mongodb+srv:// or mongodb://.');
    else {
      // A mongodb:// URI can list several hosts separated by commas, so the hosts are read by hand.
      const afterScheme = uri.slice(uri.indexOf('://') + 3);
      const authority = afterScheme.split('/')[0].split('?')[0];
      const hosts = authority.slice(authority.lastIndexOf('@') + 1).split(',').map((hostPort) => hostPort.replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase());
      if (hosts.some((host) => isLocalHost(host))) problems.push('MONGODB_URI points at localhost or 127.0.0.1.');
      if (isPlain) {
        const options = new URLSearchParams(uri.includes('?') ? uri.slice(uri.indexOf('?') + 1) : '');
        const tls = options.get('tls') ?? options.get('ssl');
        if (tls !== 'true') problems.push('MONGODB_URI uses mongodb:// without tls=true, so the connection is not encrypted. Use mongodb+srv:// or add tls=true.');
      }
    }
  }

  // Turnstile: the real secret of a production widget, never one of Cloudflare's published test secrets.
  if (missing(env.TURNSTILE_SECRET_KEY)) problems.push('TURNSTILE_SECRET_KEY is not set.');
  else if (isTestSecret(env.TURNSTILE_SECRET_KEY.trim())) problems.push('TURNSTILE_SECRET_KEY is one of Cloudflare\'s published test secrets. Use the secret of your production widget.');

  if (missing(env.TURNSTILE_ALLOWED_HOSTNAMES)) problems.push('TURNSTILE_ALLOWED_HOSTNAMES is not set. Set it to the hostname of the frontend.');
  else if (env.TURNSTILE_ALLOWED_HOSTNAMES.split(',').map((name) => name.trim().toLowerCase()).some((name) => isLocalHost(name))) {
    problems.push('TURNSTILE_ALLOWED_HOSTNAMES contains localhost or 127.0.0.1.');
  }

  // Redis is optional, but if it is configured the connection must be encrypted (a hosted Redis is reached over the internet).
  if (!missing(env.REDIS_URL) && !env.REDIS_URL.trim().startsWith('rediss://')) problems.push('REDIS_URL is set but does not start with rediss:// (the connection would not be encrypted).');

  // TRUST_PROXY: behind a hosting proxy, req.ip is the proxy's address unless this says how many proxies to trust.
  // Left empty, every visitor would share one rate limit. There is no safe default, so it must be set on purpose.
  if (missing(env.TRUST_PROXY)) problems.push('TRUST_PROXY is not set. Set it to the number of proxies in front of the API (the hosting platform tells you).');

  return problems;
};

// Throws one Error listing every problem, or returns quietly. Called at start-up when NODE_ENV=production.
export const validateProductionConfig = (env) => {
  const problems = productionConfigProblems(env);
  if (problems.length > 0) {
    throw new Error(`The production configuration is not safe to start with (${problems.length} problem${problems.length === 1 ? '' : 's'}):\n- ${problems.join('\n- ')}`);
  }
};
