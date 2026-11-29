# 038. A split hosting layout: Vercel, Render, Atlas, Upstash
Status: accepted (deployed)
Date: 2026-11-16

## Context
The goal is a live link a recruiter can open, deployed in a way that is secure, repeatable and honest about its limits, at no cost. The app has a static React frontend, a long-lived Node API, MongoDB and an optional Redis.

## Decision
- **Frontend:** Vercel, as a static Vite build. A global CDN, free, deploys on push, and `vercel.json` gives deep-link rewrites and headers.
- **API:** a Render web service on the free plan, defined by `render.yaml`. It runs a long-lived Node process (Vercel's strength is static files and short functions, not this).
- **Database:** MongoDB Atlas, free cluster. **Cache and rate limit counters:** Upstash Redis, free, TLS. **Captcha:** a production Cloudflare Turnstile widget.
- Two origins (the frontend and the API) mean the browser enforces CORS ([039](039-cors-exact-origin-no-wildcards.md)).

## Alternatives considered
- **Everything on one host** (the API serving the built frontend): one origin and no CORS, which is simpler. Not chosen: a free API host that sleeps would also sleep the whole site, and the architecture document and the plan already separated the layers.
- **Frontend on Render's static hosting too:** possible and free (Render's documentation lists static sites); not chosen because a CDN-backed static host is the usual fit and the owner picked Vercel.
- **Serverless functions for the API:** a different model (cold starts per function, no long-lived Redis connection or in-process state). The project is written as a long-running Express server.
- **Render's own Postgres or Key Value:** the app uses MongoDB, and Render's free Postgres database expires after 30 days (Render documentation, read 2026-11-16).
- **A paid plan:** removes the cold start and adds a persistent disk and backups. Out of scope for a free demo.

## Consequences
- The free tiers set the limits, listed in [docs/deployment.md](../../deployment.md): a sleeping API (about a minute to wake), no backups unless enabled, a database that may have to accept connections from any address, and a Redis quota of 500,000 commands a month.
- Four accounts to create and four sets of secrets to hold. The secrets never enter the repository or a chat ([042](042-environment-variables-not-env-files-in-production.md)).
- Platform facts in this record come from documentation read on 2026-11-16; the ones I could not read are marked "unverified" in the runbook. Render's own documentation says free instances are not for production applications.
- Deployed on this layout in Phase 8 (Parts B and C). The record was written before the deployment, from the plan and the code prepared for it.
