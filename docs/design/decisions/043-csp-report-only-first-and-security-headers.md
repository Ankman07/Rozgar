# 043. Security headers, and a Content Security Policy in report-only mode first
Status: accepted (the policy is not enforcing yet)
Date: 2026-11-16

## Context
Vercel serves static files, so response headers come from `frontend/vercel.json`. A Content Security Policy (CSP) tells the browser which sources a page may load scripts, styles, frames and connections from. A wrong CSP silently breaks the page, and I cannot test one against the real site from here.

## Decision
`vercel.json` sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, and a CSP as **`Content-Security-Policy-Report-Only`**:
`default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' __API_ORIGIN__; frame-src https://challenges.cloudflare.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`.
- `__API_ORIGIN__` is a placeholder until the API address is known; `npm run check:deploy` fails while it is present.
- The owner opens the live site with the console open, fixes any reported violation for something the app really needs, then renames the header to `Content-Security-Policy` and checks again (runbook step 8).

## Alternatives considered
- **Enforce from the start:** a wrong policy blocks the page or the Turnstile widget with no way for me to see it. Report-only logs violations and blocks nothing.
- **No CSP:** a CSP is the defense in depth against injected script (see below).
- **A nonce-based style policy instead of `'unsafe-inline'` for styles:** stricter; the app uses inline `style` attributes in a few places (and the Turnstile widget may need it), and a static host cannot add a per-request nonce. `'unsafe-inline'` is allowed for **styles only**, never for scripts. This is a known weakness, written down.
- **`frame-ancestors` only, without `X-Frame-Options`:** both are set; I did not verify how browsers treat `frame-ancestors` inside a report-only header, so `X-Frame-Options: DENY` is the one that is certainly enforced.

## Consequences
- **What a CSP stops that CORS does not.** CORS decides whether a page on another origin may *read* an answer from the API. It says nothing about what code runs in *your own* page. A CSP limits that: if an attacker manages to inject a script tag or an inline handler into the page (XSS), the browser refuses to run it unless the source is allowed, and refuses to send data to an origin that is not in `connect-src`. That matters here because the login token is kept in `localStorage`, which any injected script could read ([010](010-bearer-token-in-localstorage.md)).
- In report-only mode the header protects nothing yet; it only reports. Violations appear in the browser console (no `report-uri` is set, so nothing is collected centrally).
- Cloudflare's script and frame origin must be allowed, as Phase 6 planned (`challenges.cloudflare.com`). Whether that is *all* the widget needs is exactly what the console check is for.
- `/assets/*` also gets a one-year immutable cache header, because those files have hashed names; I did not verify Vercel's handling of that header.
- The API's own responses carry helmet's headers (a restrictive CSP for JSON, HSTS, nosniff); the smoke test checks them.
