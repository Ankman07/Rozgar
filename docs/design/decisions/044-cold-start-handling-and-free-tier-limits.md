# 044. Cold starts and the free tiers: what the design absorbs, and what it does not
Status: accepted
Date: 2026-11-16

## Context
Free tiers have limits that shape the design. Facts read in the platforms' documentation on 2026-11-16: a Render free web service spins down after **15 minutes** without inbound traffic and takes **about a minute** to wake; it has 750 instance hours a month, no persistent disk, may be restarted at any time, and may be suspended if it starts a high volume of outbound traffic; Atlas free clusters hold 0.5 GB with a 500-connection cap, run MongoDB 8.0, pause after 30 days idle, and can have backups enabled; Upstash free allows **500,000 commands a month** and 250 MB. (Render's own documentation says free instances are not for production applications.)

## Decision
Absorb what the design already tolerates and say plainly what it does not.
- **A stateless API** (no local files, no session in memory) loses nothing when it sleeps or restarts.
- **A cache and rate limit counters that fail open.** If Redis is slow, down, or out of quota, requests are served from MongoDB and rate limiting stops: the site keeps working.
- **Cold start in the frontend:** a request still waiting after **3 seconds** shows a calm notice ("The server is waking up. This can take up to a minute."), which disappears when the answer arrives. Nothing is retried in a loop: the request just waits. The README says the demo runs on a free tier and the first load can be slow.
- **Graceful shutdown** so a restart does not cut requests in the middle ([the shutdown code](../../../backend/src/shutdown.js)).
- **Redis usage counted from the code** (3 commands for a cached list view, 4 for a successful login), compared with the quota, and the platform's probes moved ahead of the rate limiter so they cost none ([041](041-liveness-and-readiness-endpoints.md)).

## Alternatives considered
- **A keep-alive pinger** (a scheduler that calls the API every 10 minutes): keeps it awake but spends the 750 hours and Redis commands, and is a workaround for the limit rather than honest about it.
- **Retry the first request automatically:** risks piling requests on a starting server, and the brief said not to loop.
- **A paid plan:** removes the cold start; out of scope.
- **Hide the delay:** the message says what is happening instead.

## Consequences
- **Where it does not cope:**
  - The first request after a quiet period really takes tens of seconds, and a visitor may leave.
  - Render free has no fixed IP, so the Atlas allow-list may have to accept every address; the database is then protected only by its password and TLS. (Render documents fixed per-region outbound ranges shared by all customers, which could narrow it: runbook.)
  - If the Upstash quota is exhausted, caching **and rate limiting stop silently**, which also removes the brute-force protection. What Upstash does at the limit on the free plan, I did not verify.
  - No backups unless the owner enables them; no monitoring or alerts.
- The 3 seconds is my choice, not a measured threshold; I did not measure real cold start times (the owner does in Part B).
- Tests cover the notice (it appears at 3 seconds, goes away on the answer, on failure and on cancel, and nothing is retried).
