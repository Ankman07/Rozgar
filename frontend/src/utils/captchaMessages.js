// What to tell the user for each captcha `code` the API can return (never match on the message text).
// Returns null for any other error. The caller resets the widget for the first two codes, because a token
// works once.
const MESSAGES = {
  captcha_required: 'Please complete the verification and try again.',
  captcha_failed: 'Please complete the verification and try again.',
  captcha_unavailable: 'Verification is unavailable right now. Please try again in a moment.',
};

export const captchaMessage = (err) => MESSAGES[err?.code] ?? null;
