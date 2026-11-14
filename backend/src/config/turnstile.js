// Turnstile settings, read from the environment and checked in one place.
//
// The three secrets below are Cloudflare's PUBLISHED test values (developers.cloudflare.com/turnstile/troubleshooting/testing).
// They are not secrets, and they are the reason there is no "turn the captcha off" setting: development and tests run
// the real code path against a test secret that has a fixed outcome.
export const TEST_SECRETS = Object.freeze({
  alwaysPass: '1x0000000000000000000000000000000AA',
  alwaysFail: '2x0000000000000000000000000000000AA',
  alreadySpent: '3x0000000000000000000000000000000AA',
});

export const DEFAULT_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const DEFAULT_TIMEOUT_MS = 3000;
const MAX_TIMEOUT_MS = 10_000;

export const isTestSecret = (secret) => Object.values(TEST_SECRETS).includes(secret);

// Pure: takes an env object, returns the settings or throws an Error whose message says what to fix.
// Nothing here reads the network or process.env, so tests can pass any env.
export const buildTurnstileConfig = (env) => {
  const production = env.NODE_ENV === 'production';
  const secret = (env.TURNSTILE_SECRET_KEY ?? '').trim();

  if (!secret) {
    throw new Error(
      production
        ? 'TURNSTILE_SECRET_KEY is not set. Set it to the secret key of your Turnstile widget (Cloudflare dashboard, Turnstile).'
        : 'TURNSTILE_SECRET_KEY is not set. Copy .env.example to .env (it holds Cloudflare\'s published test secret for development).'
    );
  }
  if (production && isTestSecret(secret)) {
    throw new Error('TURNSTILE_SECRET_KEY is one of Cloudflare\'s published test secrets, which always pass or always fail. Use the real secret of your Turnstile widget in production.');
  }

  const allowedHostnames = (env.TURNSTILE_ALLOWED_HOSTNAMES ?? 'localhost')
    .split(',')
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);
  if (allowedHostnames.length === 0) {
    throw new Error('TURNSTILE_ALLOWED_HOSTNAMES is empty. List the hostnames your site is served from, comma-separated (for example localhost).');
  }

  const timeoutText = (env.TURNSTILE_TIMEOUT_MS ?? '').trim();
  const timeoutMs = timeoutText === '' ? DEFAULT_TIMEOUT_MS : Number(timeoutText);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > MAX_TIMEOUT_MS) {
    throw new Error(`TURNSTILE_TIMEOUT_MS must be a whole number of milliseconds between 100 and ${MAX_TIMEOUT_MS}, got "${timeoutText}".`);
  }

  // Lets a developer point the check at a closed local port to see the "Cloudflare is unreachable" path. It is
  // refused in production so it cannot become a way to swap Cloudflare for a server that says yes to everything.
  const verifyUrl = (env.TURNSTILE_VERIFY_URL ?? '').trim() || DEFAULT_VERIFY_URL;
  if (production && verifyUrl !== DEFAULT_VERIFY_URL) {
    throw new Error('TURNSTILE_VERIFY_URL must not be set in production.');
  }
  try {
    const url = new URL(verifyUrl);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('bad protocol');
  } catch {
    throw new Error(`TURNSTILE_VERIFY_URL is not a valid http(s) URL: "${verifyUrl}".`);
  }

  return {
    secret,
    allowedHostnames,
    timeoutMs,
    verifyUrl,
    // Cloudflare's test secrets return a dummy hostname and no action, so these two checks can only be enforced
    // against a real secret. They are unit-tested with a fake fetch instead (see turnstile.test.js).
    enforceAction: !isTestSecret(secret),
    enforceHostname: !isTestSecret(secret),
  };
};

let cached;
// Read once, on first use, so importing the app (for example in a test) never fails; server.js calls it at start-up.
export const getTurnstileConfig = () => {
  cached ??= buildTurnstileConfig(process.env);
  return cached;
};
