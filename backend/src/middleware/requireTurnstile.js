import { verifyTurnstile } from '../services/turnstile.js';

// What the client is told for each outcome. The frontend reads `code`, never the message text.
const RESPONSES = {
  captcha_required: { status: 400, error: 'Please complete the verification and try again.' },
  captcha_failed: { status: 400, error: 'Verification failed. Please try again.' },
  captcha_unavailable: { status: 503, error: 'Verification is unavailable right now. Please try again in a moment.' },
};

// Which code each verifier reason becomes. "unavailable" is a refusal on purpose (fail closed): if we cannot
// check, we do not let the request through. Reasons not listed here also fail closed.
const CODE_FOR_REASON = {
  missing: 'captcha_required',
  invalid: 'captcha_failed',
  expired_or_used: 'captcha_failed',
  action_mismatch: 'captcha_failed',
  hostname_mismatch: 'captcha_failed',
  unavailable: 'captcha_unavailable',
};

const refuse = (res, code) => res.status(RESPONSES[code].status).json({ error: RESPONSES[code].error, code });

// requireTurnstile('login') runs after validation and the rate limiters and before the handler, so a malformed
// request never costs a call to Cloudflare, and a request that fails the check never costs a password hash.
// `verify` can be replaced in tests.
export const requireTurnstile =
  (action, { verify = verifyTurnstile } = {}) =>
  async (req, res, next) => {
    // Take the token out of the body for good. Nothing after this point (handlers, models) ever sees it.
    const { turnstileToken: token, ...rest } = req.body ?? {};
    req.body = rest;

    // No token: answer here. The verifier is not called, so Cloudflare is not either.
    if (typeof token !== 'string' || token.trim() === '') return refuse(res, 'captcha_required');

    let result;
    try {
      result = await verify({ token, remoteIp: req.ip, expectedAction: action });
    } catch {
      result = { ok: false, reason: 'unavailable' }; // the verifier should not throw; if it does, fail closed
    }

    if (result?.ok === true) return next();
    return refuse(res, CODE_FOR_REASON[result?.reason] ?? 'captcha_unavailable');
  };
