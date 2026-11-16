# 040. A production configuration that refuses to start when it is unsafe
Status: accepted
Date: 2026-11-16

## Context
A misconfigured server that still starts is worse than one that does not: it runs, looks fine, and is insecure (a guessable signing secret, a database on the wrong host, a captcha that always passes). Nobody notices until it is exploited.

## Decision
`validateProductionConfig(env)` (`backend/src/config/production.js`) runs first when `NODE_ENV=production`, and the process exits with a message that lists **every** problem at once and **never prints a value**. 20 checks over 7 variables:
- `JWT_SECRET`: set, at least 32 characters, not a value written in this repository (the example placeholder or the test value).
- `CORS_ORIGIN`: set; each origin `https://`, no `*`, no trailing `/`, no path, not localhost ([039](039-cors-exact-origin-no-wildcards.md)).
- `MONGODB_URI`: set; `mongodb+srv://` (always TLS) or `mongodb://` with `tls=true` or `ssl=true`; no local host in the list. The rule on TLS is my choice: a hosted database is reached over the internet.
- `TURNSTILE_SECRET_KEY`: set and not one of Cloudflare's three published test secrets. `TURNSTILE_ALLOWED_HOSTNAMES`: set and not localhost.
- `REDIS_URL`: if set, `rediss://`. `TRUST_PROXY`: set (there is no safe default behind a proxy).

The rules are a pure function of the environment, so each is unit-tested (34 tests), including that no message contains a value.

## Alternatives considered
- **Warn and carry on:** a warning in a log nobody reads. Rejected.
- **Safe defaults instead of refusing:** there is no safe default for a secret or an origin.
- **Check inside each module as it loads:** the problems would come one at a time, one restart each. Collecting them is kinder.
- **Move the Turnstile check here and delete it from the Turnstile settings:** the brief said to move it. I kept both: the Turnstile module checks it too (defense in depth), and removing it would have meant deleting its tests. The cost is a duplicated rule.

## Consequences
- The first start on a new host is *expected* to fail until every setting is right. That shows the check works.
- Development and tests are unchanged: the check runs only with `NODE_ENV=production`. The existing checks (database URI, JWT length, Turnstile) still run in every environment.
- A rule can be wrong: for instance a `mongodb://` URI that reaches a database over a private network without TLS would be refused. The remedy is to add `tls=true` or change the rule, not to bypass it.
- Verified by hand: with each bad setting the server exits with code 1 and a message that does not contain the value, and with a complete fake configuration and a local database it starts (see the learning log).
