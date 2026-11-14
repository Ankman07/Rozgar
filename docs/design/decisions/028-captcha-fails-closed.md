# 028. The captcha check fails closed
Status: accepted
Date: 2026-11-14

## Context
Phase 5 made the cache and the rate limiters fail open: if Redis is down, requests go through. Turnstile also depends on an outside service. We have to decide what happens when Cloudflare is unreachable, slow, or answers something we do not understand.

## Decision
Refuse the request with 503 and `code: "captcha_unavailable"`. The wait is capped by `TURNSTILE_TIMEOUT_MS` (3000 by default). Unknown error codes, non-200 answers, a body that is not JSON, and JSON of the wrong shape are all treated the same way. A rejected secret (`invalid-input-secret`) is also a 503: it is our configuration, not the visitor's mistake.

This is different from Phase 5 on purpose. The cache is an optimization: when it fails, the answer is still correct. Turnstile is a security gate: a gate that opens whenever it cannot check provides no protection, because an attacker only has to make the check fail.

## Alternatives considered
- **Fail open for login only, relying on the rate limits:** keeps people logging in during a Cloudflare outage, and the limits still slow guessing. Not chosen: it would make "block Cloudflare" a way to bypass the captcha for guessing, and the rate limits are per address, which is the weakness the captcha is there to cover. It remains a reasonable option if an outage ever proves costly.
- **Retry the call:** adds delay on every failure. Not done; the visitor can press the button again.
- **Cache successful verifications:** tokens are single use, so there is nothing to reuse.

## Consequences
- During a Cloudflare outage, or a network problem between the API and Cloudflare, nobody can register or log in. Existing sessions keep working.
- The timeout bounds how long a visitor waits: I measured 3.0 s with an endpoint that accepts the connection and never answers, and 5 to 55 ms with a closed port, both for register and login.
- At most one warning is logged per 30 seconds, with the error name or Cloudflare's documented error code and never the token or the secret.
- The frontend shows "Verification is unavailable right now. Please try again in a moment."
