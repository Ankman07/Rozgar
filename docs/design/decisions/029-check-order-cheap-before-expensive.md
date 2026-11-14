# 029. Check order: cheap before expensive
Status: accepted
Date: 2026-11-14

## Context
A login or registration request passes through several checks that cost very different amounts: counting a request in a limiter (cheap), validating the body (cheap), calling Cloudflare (a network round trip), hashing or comparing a password with bcrypt (deliberately slow CPU work), and the database.

## Decision
In this order: the general rate limit (all `/api`), JSON parsing, `validate` (zod), the login or register rate limiters, `requireTurnstile`, then the handler. A request that fails a check stops there and never pays for the later ones.

## Alternatives considered
- **Turnstile first:** a malformed body would cost a Cloudflare call for nothing.
- **Limiters before validation (the Phase 5 order):** simpler to explain, but a malformed body counted as a failed login. Validation now runs first, so the 5-failed-logins allowance is spent only by real guesses; the general limiter still counts malformed requests.
- **Handler first, captcha last:** every guess would run bcrypt before the captcha is checked, which is the cost the captcha is meant to avoid.

## Consequences
- A request that fails Turnstile still counts against the limiters, because they run first. Observed: 5 login attempts with a failing captcha returned 400, the 6th returned 429, and a different email from the same address was still answered with 400.
- Observed with a stand-in server that counts calls: a missing token, a 3,000-character token and three kinds of malformed body made 0 calls; one well-formed request made exactly 1.
- Validation errors no longer count towards the failed-login or registration limits. They are only limited by the general limit.
- The order is written as a comment in `authRouter.js`; changing it silently would change both speed and cost.
