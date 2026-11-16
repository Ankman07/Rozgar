// The pure parts of scripts/smokeTest.js (no network), so they can be unit-tested.

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '::1'];

// Returns the URL without a trailing slash, or throws with a clear message. Only https is allowed, except for a
// server on this machine: a smoke test sends nothing secret, but aiming it at a plain-http remote address is a mistake.
export const normalizeBaseUrl = (text, label) => {
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new Error(`${label} is not a valid URL.`);
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL_HOSTS.includes(host))) {
    throw new Error(`${label} must start with https:// (http:// is only allowed for localhost).`);
  }
  return `${url.protocol}//${url.host}`;
};

export const median = (numbers) => {
  if (numbers.length === 0) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

// Does a CORS response allow this origin to read it? Allowed means the header is the origin itself, or "*".
export const corsAllowsOrigin = (headers, origin) => {
  const allowed = headers.get('access-control-allow-origin');
  return allowed === origin || allowed === '*';
};

// The helmet defaults that matter, and what the API must NOT say about itself.
export const missingSecurityHeaders = (headers) => {
  const missing = [];
  if (headers.get('x-content-type-options') !== 'nosniff') missing.push('X-Content-Type-Options: nosniff');
  if (!headers.get('strict-transport-security')) missing.push('Strict-Transport-Security');
  if (!headers.get('content-security-policy')) missing.push('Content-Security-Policy');
  if (!headers.get('referrer-policy')) missing.push('Referrer-Policy');
  if (headers.get('x-powered-by')) missing.push('(X-Powered-By should be absent)');
  return missing;
};

export const hasRateLimitHeaders = (headers) => Boolean(headers.get('ratelimit') && headers.get('ratelimit-policy'));

// Is this a paginated list in the documented shape?
export const isPageEnvelope = (body) =>
  body !== null &&
  typeof body === 'object' &&
  Array.isArray(body.data) &&
  ['page', 'limit', 'total', 'totalPages'].every((key) => Number.isInteger(body[key]));

// The JSON 404 the API sends for an unknown route.
export const isNotFoundShape = (body) => body !== null && typeof body === 'object' && typeof body.error === 'string' && /not found/i.test(body.error);
