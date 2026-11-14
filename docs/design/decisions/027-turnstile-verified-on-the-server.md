# 027. Turnstile tokens are verified on the server
Status: accepted
Date: 2026-11-14

## Context
Registration and login are the targets of scripts: mass sign-ups and password guessing. Phase 5 limits how often one address may try; it cannot tell a person from a script, and a script with many addresses stays under per-address limits.

## Decision
Use Cloudflare Turnstile. The browser solves a challenge and receives a token; the form sends it as `turnstileToken`; the API sends every token to Cloudflare's `siteverify` endpoint and refuses the request unless Cloudflare says it is valid. The widget alone protects nothing: a token is only a claim, and anyone can call the API without the page. The check also requires the `action` of the route (`register` or `login`) and, with a real secret, an allowed `hostname`.

## Alternatives considered
- **Check only in the browser:** an attacker skips the page and posts to the API. The widget would stop only people who use the page, which are not the people being stopped.
- **A different captcha (reCAPTCHA, hCaptcha):** the same server-side shape. Turnstile was chosen by the project owner; it is mostly invisible, which suits slow phones and low patience.
- **Rate limits only:** already in place, and they answer "how often?", not "is this a person?". They are kept alongside.
- **Email verification:** a different defense (it limits fake accounts, not guessing). Not done yet.

## Consequences
- Every register and login request costs one extra HTTPS call to Cloudflare. Measured (one machine, one connection, test secret): about 16 ms with an open connection, 63 to 113 ms after idle time, and about 190 ms to 1.1 s for a first call (`docs/metrics.md`).
- The API depends on a third party being reachable ([028](028-captcha-fails-closed.md)).
- A captcha does not stop people paid to solve challenges or a determined, targeted attacker.
- Facts checked against Cloudflare's current documentation on 2026-11-14: the script URL and `render=explicit`; the endpoint; the `secret`, `response`, `remoteip` and `idempotency_key` fields; the response fields; the error codes; the 2048-character and 300-second token limits; single use; the test keys. Differences from what was expected: there are also two invisible test site keys; the docs say a test secret accepts only the dummy token, but the always-pass secret accepted another string too when I called it; `action` is limited to 32 letters, digits, `_` and `-`; `expired-callback` does not reset the widget; token reuse detection is eventually consistent (so a replay within seconds may still succeed). I did not read Cloudflare's Turnstile Privacy Addendum.
