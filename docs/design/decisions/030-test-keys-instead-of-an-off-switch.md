# 030. Cloudflare's test keys instead of an off switch
Status: accepted
Date: 2026-11-14

## Context
Development and automated tests need to get past the captcha. The usual shortcut is a setting such as `DISABLE_CAPTCHA=true`.

## Decision
No setting turns the check off. Development uses Cloudflare's published test keys (site key `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`), which run the real code and the real HTTPS call with a fixed outcome. There are two more test secrets for "always fails" and "already used". In production (`NODE_ENV=production`) the server refuses to start if `TURNSTILE_SECRET_KEY` is missing or is one of the three test secrets, and refuses a `TURNSTILE_VERIFY_URL` override.

The test secrets return the hostname `example.com` and no `action`, so the hostname and action checks are enforced only when the secret is not a test secret. Unit tests cover those two checks with a fake `fetch`. They have not been exercised against Cloudflare with a real secret.

## Alternatives considered
- **A disable flag:** one wrong value in a deployed environment removes the protection silently, and the code path used in development differs from production. The flag also invites "just for now".
- **Always-pass fake in development code:** the same problem, and it would be code that exists only to weaken a check.
- **Real keys in development:** needs a Cloudflare account for everyone, and automated browsers are detected as bots.

## Consequences
- Development, tests and production differ only in which key is configured.
- `TURNSTILE_VERIFY_URL` exists so a developer can point the check at a closed port and see the 503 path; because it could replace Cloudflare with a server that says yes, the server refuses it in production.
- A missing secret stops the server in every environment. People with a `.env` from before this phase must add the three `TURNSTILE_*` lines.
- Test keys are published by Cloudflare and are not secrets, so they may be committed in `.env.example`; real keys never may.
