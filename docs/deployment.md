# Deployment runbook

How the live demo is put together, step by step, and how to take it down or roll it back. **The app is deployed** on this layout: the plan was prepared in Phase 8 Part A, carried out by the owner in the dashboards (Part B) and checked from outside afterwards (Part C). The steps below stay as the runbook for redeploying or rebuilding it.

Platform facts below were checked against each platform's current documentation on **2026-11-16**. Every claim is marked **verified** (read in the documentation that day) or **unverified** (from general knowledge, or not reachable). Prices, free-tier limits and menu names change often: when something in a dashboard does not match this file, trust the dashboard and fix this file.

## 1. The layout

| Layer | Host | What runs there | Public? |
| --- | --- | --- | --- |
| Frontend | Vercel | the static Vite build (`frontend/`), with `vercel.json` for deep links and security headers | yes |
| API | Render web service (free) | `npm run start:prod` in `backend/`, defined by `render.yaml` | yes (HTTPS) |
| Database | MongoDB Atlas, free cluster | the documents | reachable from the internet, protected by a password and TLS |
| Cache and rate limit counters | Upstash Redis, free | optional; the API works without it | reachable from the internet, protected by a password and TLS |
| Captcha | Cloudflare Turnstile | a production widget | yes |
| Source and CI | GitHub, GitHub Actions | `.github/workflows/ci.yml` | public repository |

```
browser ──► Vercel (static files)            browser ──► Render (API) ──► Atlas (MongoDB)
   │                                                   │      └──────► Upstash (Redis, optional)
   └──► Cloudflare (widget script and token)           └──► Cloudflare (siteverify)
```

The browser loads the page from Vercel, then calls the API on Render directly (a different origin, hence CORS). The API checks Turnstile tokens with Cloudflare, reads and writes MongoDB, and uses Redis if it is configured.

## 2. Environment variables

The API reads its settings from the environment. In production there is no `.env` file: the platform injects them. **Never put a secret in this repository, in a chat or in a screenshot.** The frontend variables are different: Vite writes every `VITE_*` value into the JavaScript bundle, so they are public by design, and only the API address and the Turnstile **site** key are used.

### API (set in Render; `render.yaml` carries the ones that are not secret)

| Name | Required in production | Public or secret | Example (placeholder) | Where it is set |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | yes (`production`) | public | `production` | `render.yaml` (Render also sets it by default, at run time only: **verified**) |
| `NODE_VERSION` | recommended | public | `22` | `render.yaml` |
| `PORT` | no | public | | set by Render (default 10000: **verified**); do not set it |
| `MONGODB_URI` | yes | **secret** | `mongodb+srv://<db-user-and-password>@<cluster-host>/rozgar?...` | Render dashboard |
| `JWT_SECRET` | yes | **secret** | a new random value, 32 characters or more | Render dashboard |
| `JWT_EXPIRES_IN` | no (default 1h) | public | `1h` | `render.yaml` |
| `CORS_ORIGIN` | yes | public | `https://<your-frontend-host>` | Render dashboard |
| `TURNSTILE_SECRET_KEY` | yes | **secret** | the secret key of the production widget | Render dashboard |
| `TURNSTILE_ALLOWED_HOSTNAMES` | yes | public | `<your-frontend-host>` | Render dashboard |
| `TRUST_PROXY` | yes | public | `1` (a first guess, checked in Part C) | `render.yaml` |
| `REDIS_URL` | no (without it: no cache) | **secret** | `rediss://<user-and-password>@<host>:<port>` | Render dashboard |
| `CACHE_TTL_SECONDS` | no (default 60) | public | `60` | `render.yaml` |
| `RATE_LIMIT_API_MAX`, `RATE_LIMIT_API_WINDOW_SECONDS`, `RATE_LIMIT_LOGIN_IP_MAX`, `RATE_LIMIT_LOGIN_IP_WINDOW_SECONDS`, `RATE_LIMIT_LOGIN_FAILED_MAX`, `RATE_LIMIT_LOGIN_FAILED_WINDOW_SECONDS`, `RATE_LIMIT_REGISTER_MAX`, `RATE_LIMIT_REGISTER_WINDOW_SECONDS` | no (defaults in the code) | public | | only if you want other limits |
| `TURNSTILE_TIMEOUT_MS` | no (default 3000) | public | `3000` | only if needed |
| `MONGOOSE_AUTO_INDEX` | no | public | | leave unset (indexes are built at start-up) |
| `LOG_REQUESTS` | no | public | | development only; production always logs one JSON line per request |
| `TURNSTILE_VERIFY_URL` | **must not be set** | | | the server refuses to start in production if it is set |
| `ALLOW_DESTRUCTIVE_SCRIPTS` | **must not be set** | | | for local scripts only |

With `NODE_ENV=production` the server refuses to start unless the required settings are safe (`backend/src/config/production.js`: 20 checks on 7 variables). It lists every problem without printing a value.

### Frontend (set in Vercel)

| Name | Required | Public or secret | Example (placeholder) | Where it is set |
| --- | --- | --- | --- | --- |
| `VITE_API_URL` | yes | public | `https://<your-api-host>.onrender.com` (https, no trailing slash) | Vercel project settings |
| `VITE_TURNSTILE_SITE_KEY` | yes | public | the site key of the production widget | Vercel project settings |

`npm run build:prod` (the build command in `frontend/vercel.json`) fails with a clear message if either is missing, if the API address is not https, or if the site key is one of Cloudflare's published test keys.

## 3. Order of setup (Part B)

Do these in order. Keep every secret in a password manager.

1. **Make the repository ready.** Work through `docs/before-going-public.md`: clean or recreate the history, rotate the old credentials, fill in the license name, push, check that the three CI jobs pass.
2. **MongoDB Atlas.** Create a free cluster. Create a database user used only by this app, with the `readWrite` role on the single database `rozgar` (not an admin user). Copy the connection string, and make sure it names the database `rozgar`.
   - *Network access.* Render's documentation says services send outbound traffic through **fixed IP ranges per region, shared by all Render customers in that region**, listed in the dashboard under the service's *Connect → Outbound* tab (**verified**; the page I read mentions an exception only for old Oregon workspaces, and says nothing special about free services). So you may be able to allow just those ranges instead of `0.0.0.0/0`. If you cannot, or the connection fails, allow `0.0.0.0/0`, and understand that the database is then protected only by the password and TLS: use a long random password. Dedicated static outbound IPs exist but are a paid add-on (**verified**).
   - *Atlas free-cluster limits* (**verified**): 0.5 GB of data, 500 connections, 100 databases and 500 collections, MongoDB **8.0** (the tests run on 7.0.45; nothing has been run against 8.0), paused automatically after 30 days with no connections. The documentation says you **can** enable backups on a free cluster (a daily snapshot, up to four kept): I have not checked the terms, so look at the dashboard before relying on it.
3. **Upstash Redis.** Create a free database in the region nearest to Render. Copy the `rediss://` connection string (with TLS and password). Free limits (**verified** from the pricing page): 250 MB data (the table says a 256 MB maximum), 10 GB bandwidth per month, **500,000 commands per month**, 1 database, 10,000 commands per second. The steps in the console are **unverified**.
4. **Cloudflare Turnstile.** Create a **new production widget**, managed mode. Keep the published test keys for local work. Copy the site key and the secret key. Add the frontend hostname to the widget's allowed domains after step 6.
5. **Render (API).** Create a web service from the GitHub repository, or use the Blueprint (`render.yaml`). The values in the file: root directory `backend`, build command `npm ci --omit=dev`, start command `npm run start:prod`, health check `/api/health`, Node 22, automatic deploys only after the GitHub checks pass (`autoDeployTrigger: checksPass`, **verified** as a supported value). Fill in the dashboard variables from the table above. With `sync: false` Render asks for those values **only when the Blueprint is first created**; a variable added later must be added by hand (**verified**). The first start is **expected to fail** if `CORS_ORIGIN` and `TURNSTILE_ALLOWED_HOSTNAMES` are placeholders: that is the fail-fast check working. Note the service's `https://...onrender.com` address.
6. **Vercel (frontend).** Import the repository and set **Root Directory** to `frontend` (**verified** in Vercel's monorepo documentation). Set `VITE_API_URL` and `VITE_TURNSTILE_SITE_KEY`. The build command comes from `vercel.json` (`npm run check:deploy && npm run build:prod`), so a leftover placeholder fails the deploy. Deploy and note the production address.
7. **Wire them together.** In Render set `CORS_ORIGIN` to the exact Vercel origin (`https://...vercel.app`, no trailing slash) and `TURNSTILE_ALLOWED_HOSTNAMES` to its hostname. In `frontend/vercel.json`, the `connect-src` entry names the Render origin (`https://rozgar-api.onrender.com`, which must match `VITE_API_URL`). If you rebuild under another address, change it there (and the two addresses in `frontend/index.html`), run `cd frontend && npm run check:deploy`, commit, push; Vercel redeploys.
8. **Check the Content Security Policy.** The header is `Content-Security-Policy-Report-Only`, so a mistake logs to the browser console and blocks nothing. Open the live site with the developer console open, use the login, sign-up (including the Turnstile widget), search and dashboard pages, and read the console. Fix any violation for something the app really needs, then rename the header to `Content-Security-Policy`, push, and repeat the walk-through.
9. **Create demo data by hand through the site** (fake data only): one contractor, one laborer, 8 to 10 realistic jobs, an application and its acceptance. No script inserts data into a hosted database. Do not publish the demo passwords.
10. **Measure** what the assistant cannot: the cold start (wait about 15 minutes for the service to sleep, then time the first page load and the first API call), and optionally Lighthouse.
11. **Record** a short GIF of the main flow (no personal data) as `docs/demo.gif`, and take two or three screenshots.
12. Give the assistant **only public values** for Part C: the two addresses, your timings, scores, and the media files.

### Checks on a Preview deployment (by hand)

No test here can run Vercel's routing, so after changing `vercel.json` check these with plain GET requests:

| Request | Expect |
| --- | --- |
| `/login` | 200, the app |
| `/jobs?q=welding` | 200, the app, with the search applied |
| `/does-not-exist.png` | 404, not the app's HTML |
| `/favicon.ico` and `/robots.txt` | 200, an icon and plain text |
| any page's response headers | `Permissions-Policy: camera=(), microphone=(), geolocation=()` |

A Preview address cannot call the API (CORS allows one origin), so these checks cover the static site only.

### Cold start, as measured

One sample, reported on 2026-12-07 (the time of day was not recorded): the first `GET /api/health` from the live site took **28.5 s**; the next requests took 242 ms (`/api/ready`) and 1,084 ms (`/api/jobs?limit=2`). A single measurement is not a benchmark. It also suggests the instance was asleep, so check that the uptime monitor on `/api/health` is running with an interval of at most 5 minutes.

## 4. Rolling back, and rebuilding

**A bad deploy of the API.** In the Render dashboard, redeploy or roll back to an earlier deploy. On the free plan Render keeps **only the two most recent previous deploys** to roll back to (**verified**). Otherwise revert the commit on `main` and push: with `autoDeployTrigger: checksPass` Render deploys it once CI passes. A new instance must pass its health check within 15 minutes or Render cancels the deploy and keeps the old one running (**verified**).

**A bad deploy of the frontend.** In the Vercel dashboard, promote or redeploy a previous deployment, or revert and push (**unverified**: I did not read Vercel's rollback documentation).

**The database.** This project has **no migrations**: nothing in the repository changes existing data when the code is deployed. A code rollback is therefore safe today, with one caveat: the API builds the indexes its schemas declare when it starts, and a rollback does not remove an index that a newer version added (harmless, but the database keeps it). If a future change rewrites stored data, a rollback would no longer be enough and this paragraph would have to change.

**Rebuilding everything from scratch.** The repository plus this file and `render.yaml` are enough, except for what only you hold: the Atlas, Upstash and Turnstile accounts and their secrets. Follow section 3 from step 2. The demo data is not in the repository (step 9 recreates it by hand), and there is no backup unless you set one up.

**Taking the demo down.** Delete or suspend the Render service, delete the Vercel project, and remove the Atlas and Upstash databases.

## 5. What the free tiers limit, and how the design copes

| Limit (source) | What happens | How the design copes | Where it does not |
| --- | --- | --- | --- |
| Render free web service spins down after **15 minutes** without inbound traffic and takes **about a minute** to wake (**verified**) | the first request after a quiet period is slow | a stateless API with nothing to restore; the frontend says "The server is waking up. This can take up to a minute." after 3 seconds and does not retry | the first visit really is slow; a recruiter may leave |
| Render free: **750 instance hours per month** per workspace; running all month is about 720 hours (**verified**) | the service is suspended if the hours run out | one service only | a second free service in the same workspace would use the same pool |
| Render free: "may restart a service at any time", no persistent disk, no scaling, no SSH (**verified**) | a restart drops in-flight requests and everything in memory | graceful shutdown; nothing is stored on disk; the in-process single-flight and rate limit fallback are not relied on | a restart mid-request can still fail that request |
| Render may suspend a free service that **starts a high volume of traffic** to the public internet, for example to an external database (**verified**; the threshold is not given) | a suspended service | a small demo sends little | unknown threshold |
| Render health checks every few seconds, success within 5 s (**verified**) | an unhealthy instance is restarted | `/api/health` does not touch the database, and is answered before the rate limiter so probes do not use Redis commands | I did not verify whether health checks count as traffic for the 15-minute idle rule |
| Atlas free: 0.5 GB, 500 connections, a rate limit on operations, paused after 30 days idle (**verified**) | a full or paused database | the demo is small | no alerts; a paused cluster needs resuming by hand |
| Atlas allow-list may have to be `0.0.0.0/0` | the database is reachable from anywhere | strong password, TLS, a user with `readWrite` on one database | a leaked password has no second barrier |
| Upstash free: **500,000 commands per month** (**verified**) | behavior at the limit: not verified for the free plan (the text I read covered pay-as-you-go) | the cache fails open and the rate limiters fail open (`passOnStoreError`), so the API keeps working | caching **and** rate limiting stop working silently, which also removes the brute-force protection |
| No backups by default | data is lost if the cluster is lost | the demo data is fake and recreated by hand | no recovery |

**Redis commands, counted from the code** (client commands the API sends; how Upstash counts commands inside a Lua script is **unverified**):

| Request | Commands | Why |
| --- | --- | --- |
| `GET /api/jobs`, cache hit | 3 | one for the general rate limit (`EVALSHA`), one to read the cache version, one to read the entry |
| `GET /api/jobs`, cache miss | 4 | the same, plus one to store the entry |
| `POST /api/auth/login`, wrong password | 3 | the general limit, the per-address limit and the failed-attempt limit (all `EVALSHA`) |
| `POST /api/auth/login`, success | 4 | the same, plus one `DECR` to give the failed-attempt allowance back |
| `POST /api/auth/register` | 2 | the general limit and the registration limit |
| any other API request | 1 | the general limit |
| a write to a job or contractor | 1 more | the version bump (`INCR`) |
| `GET /api/health`, `GET /api/ready` | 0 | answered before the limiter |
| start-up | a few | each limiter loads its script once when Redis is ready |

At 3 commands per list view, 500,000 commands is about **166,000 list views a month** if nothing else used the quota, about 5,500 a day. A recruiter demo is far below that. Before the probes were moved ahead of the limiter, each health check would have cost one command: at one check every 5 seconds that is about 518,000 a month, more than the whole free quota (an illustration; Render does not state the interval).

## 6. Corrections to what I expected

Differences between the Part A/B expectations and what the documentation said on 2026-11-16, and what I did about each:

1. **Render free services do have outbound IP ranges** (fixed per region, shared), not "no static IP". The Atlas allow-list can possibly be narrowed to those ranges; I kept `0.0.0.0/0` as the fallback.
2. **Atlas free clusters can have backups enabled** (daily snapshot, four kept), against "no backups". I still treat the demo as having none until you turn it on and check the terms.
3. **Atlas free runs MongoDB 8.0**; development and the tests use 7.0.
4. **Upstash's free quota is per month (500K commands)**, not per day.
5. **`engines.node` must have an upper bound for Render**: an unbounded range such as `>=20` resolves to the latest Node release. I used `>=20 <25` and set `NODE_VERSION` to `22` in `render.yaml`. Render's default for new services is now Node 24.
6. **Render's `NODE_ENV=production` is set at run time only**, so the build command uses `npm ci --omit=dev` to skip the test tools, and the start command sees production.
7. **`sync: false` values are asked for only at first Blueprint creation.**
8. **A rollback on the free plan reaches only the two most recent previous deploys.**
9. The probes `/api/health` and `/api/ready` are answered before the rate limiter (a change made in this phase, because of the Redis quota and the limiter).

## 7. Unverified, and to check yourself

Vercel: environment variable handling at build time, rollback steps, and whether the immutable cache header on `/assets/` behaves as intended. Atlas and Upstash: the exact console steps and menu names. Turnstile: the exact dashboard steps. Upstash: what happens when the free quota runs out. Render: whether health checks keep a free service awake, and `maxShutdownDelaySeconds` (not set; the API's own forced exit is 10 seconds). The `TRUST_PROXY` value: `1` is a guess, tested from outside in Part C.
