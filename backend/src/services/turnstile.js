import { createThrottledWarn } from '../cache/throttledWarn.js';
import { getTurnstileConfig } from '../config/turnstile.js';

// Longest token Cloudflare documents. Anything longer cannot be genuine, so it is refused without a network call.
export const MAX_TOKEN_LENGTH = 2048;

// What Cloudflare's error codes mean for the person submitting the form, as opposed to for us.
const USER_CODES = {
  'missing-input-response': 'missing',
  'invalid-input-response': 'invalid',
  'bad-request': 'invalid',
  'timeout-or-duplicate': 'expired_or_used',
};

// Only codes Cloudflare documents are logged by name. Anything else is logged as "unknown-code", so nothing
// unexpected from the network (a test once showed a look-alike value passing a "short lowercase text" filter)
// can end up in the log.
const DOCUMENTED_CODES = new Set([
  'missing-input-secret',
  'invalid-input-secret',
  'missing-input-response',
  'invalid-input-response',
  'bad-request',
  'timeout-or-duplicate',
  'internal-error',
]);
const safeCodes = (codes) => codes.slice(0, 5).map((code) => (DOCUMENTED_CODES.has(code) ? code : 'unknown-code'));

// Builds a verifier from injected parts (fetch, settings, log), so tests can use fakes and no network.
//
// verify({ token, remoteIp, expectedAction }) resolves to { ok: true } or { ok: false, reason } and never throws.
// reason: missing | invalid | expired_or_used | action_mismatch | hostname_mismatch | unavailable.
// "unavailable" means we could not get a trustworthy answer. The caller must treat it as a refusal (fail closed).
export const createVerifyTurnstile = ({ fetchFn, secret, allowedHostnames, timeoutMs, verifyUrl, enforceAction, enforceHostname, warn = () => {} }) => {
  const callCloudflare = async (token, remoteIp) => {
    const body = new URLSearchParams({ secret, response: token });
    if (remoteIp) body.set('remoteip', remoteIp);

    const controller = new AbortController();
    let timer;
    // The timer is not unref'd on purpose: a pending check must keep the process alive until it settles.
    // The race is a second line of defence: it ends the wait even if a fetch ignores the abort signal.
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' }));
      }, timeoutMs);
    });
    try {
      return await Promise.race([
        (async () => {
          const response = await fetchFn(verifyUrl, { method: 'POST', body, signal: controller.signal });
          if (!response.ok) return { httpStatus: response.status };
          return { httpStatus: 200, data: await response.json() };
        })(),
        timeout,
      ]);
    } finally {
      clearTimeout(timer);
    }
  };

  return async ({ token, remoteIp, expectedAction } = {}) => {
    if (typeof token !== 'string' || token.trim() === '') return { ok: false, reason: 'missing' };
    if (token.length > MAX_TOKEN_LENGTH) return { ok: false, reason: 'invalid' };

    let result;
    try {
      result = await callCloudflare(token, remoteIp);
    } catch (err) {
      // Name only: the message of a network error is not ours to repeat.
      const name = typeof err?.name === 'string' && /^[A-Za-z]{1,30}$/.test(err.name) ? err.name : 'Error';
      warn(`Turnstile check unavailable (${name})`);
      return { ok: false, reason: 'unavailable' };
    }

    if (result.httpStatus !== 200) {
      warn(`Turnstile check unavailable (HTTP ${result.httpStatus})`);
      return { ok: false, reason: 'unavailable' };
    }

    const data = result.data;
    if (data === null || typeof data !== 'object' || typeof data.success !== 'boolean') {
      warn('Turnstile check unavailable (unexpected reply shape)');
      return { ok: false, reason: 'unavailable' };
    }

    if (!data.success) {
      const codes = Array.isArray(data['error-codes']) ? data['error-codes'] : [];
      const mapped = codes.map((code) => USER_CODES[code]).find(Boolean);
      if (mapped) return { ok: false, reason: mapped };
      // invalid-input-secret, internal-error, or a code we do not know: a problem on our side or Cloudflare's,
      // not something the visitor can fix. Say so, and log the codes (never the token or the secret).
      warn(`Turnstile check unavailable (error codes: ${safeCodes(codes).join(', ') || 'none'})`);
      return { ok: false, reason: 'unavailable' };
    }

    if (enforceAction && expectedAction !== undefined && data.action !== expectedAction) {
      return { ok: false, reason: 'action_mismatch' };
    }
    if (enforceHostname && !(typeof data.hostname === 'string' && allowedHostnames.includes(data.hostname.toLowerCase()))) {
      return { ok: false, reason: 'hostname_mismatch' };
    }
    return { ok: true };
  };
};

let defaultVerifier;
// The verifier the API uses: Node's built-in fetch, the settings from the environment, and a warning that is
// written at most once every 30 s so a Cloudflare outage does not flood the log.
export const verifyTurnstile = (args) => {
  if (!defaultVerifier) {
    const warn = createThrottledWarn((message) => console.warn(message));
    defaultVerifier = createVerifyTurnstile({ fetchFn: (...a) => fetch(...a), ...getTurnstileConfig(), warn });
  }
  return defaultVerifier(args);
};
