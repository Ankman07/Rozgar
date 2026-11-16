# 039. CORS allows one exact origin, never a wildcard
Status: accepted
Date: 2026-11-16

## Context
With the frontend on one origin (Vercel) and the API on another (Render), a browser applies the same-origin policy: a page may call another origin, but may only read the response if that server allows the page's origin. CORS is how the server says which origins may read. It is a **browser rule**, not authentication: it does not stop curl, a script or another server, and it protects no endpoint by itself. What it protects is a *victim's browser*: it stops a malicious page from using a visitor's session to read data from your API.

## Decision
`CORS_ORIGIN` holds the **exact** frontend origin: `https://`, the host, no trailing slash, no path. In production the server refuses to start (see [040](040-production-config-fails-fast.md)) if it is missing, contains `*`, uses plain `http://`, ends with `/`, points at localhost, or has a path. The API sends an `Access-Control-Allow-Origin` header only for an origin on the list (the `cors` package with a list, not a callback that echoes the request's origin).

## Alternatives considered
- **A wildcard such as `*.vercel.app`:** anyone can host a site on a `vercel.app` subdomain. A wildcard would let an attacker's page, opened in a victim's browser, call the API from an allowed origin. This is the attack an overly broad rule enables. (`Access-Control-Allow-Origin: *` is not an option for this API anyway when credentials are involved, but the wildcard-on-a-domain pattern is the dangerous one people reach for.)
- **Reflect whatever origin the request sends:** equivalent to allowing everyone.
- **Allow Vercel preview deployments:** each has its own URL, so allowing them means a wildcard or a list that changes every push. Not done: preview deployments **cannot call the API**. That is a stated limit, not a weakness to weaken the rule for.
- **A same-origin proxy (a Vercel rewrite from `/api` to Render):** removes CORS entirely, and is a reasonable alternative. Not chosen here because the architecture keeps the two origins, and the smoke test then checks the real CORS behavior.

## Consequences
- What CORS does **not** protect against: requests from curl or scripts (the API's own authentication, authorization, validation and rate limits do that), requests that do not need to read the response (a cross-site form post still reaches the server: this API takes a bearer token from JavaScript, not a cookie, so a cross-site page has no token to send), and anything about a compromised frontend.
- A wrong value fails loudly and early: the smoke test sends a preflight from the frontend origin (must be allowed) and from `https://evil.example` (must get no allow header).
- Anything that has to call the API from a different origin (a second site, a preview deployment) needs the exact origin added to the list on purpose.
- `CORS_ORIGIN` accepts several origins separated by commas, each validated the same way.
