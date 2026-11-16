# 042. Configuration comes from the environment, not from a file, in production
Status: accepted
Date: 2026-11-16

## Context
Locally the API reads settings from `backend/.env` through `node --env-file=.env`, which **fails when the file does not exist**. A hosting platform has no such file, and putting one in the repository would put secrets there.

## Decision
- A new script `start:prod` runs `node src/server.js` with no env file. The platform puts the settings in the process environment. `dev` and `start` still use `.env`.
- `engines.node` is `>=20 <25`, with an upper bound: Render's documentation (read 2026-11-16) says an unbounded range such as `>=20` always resolves to the latest Node release. `render.yaml` also sets `NODE_VERSION` to `22`, the version the tests run on, and `NODE_VERSION` takes precedence.
- Secrets are declared in `render.yaml` with `sync: false` (no value in the file) and entered in the dashboard. `.env.example` lists every production variable with placeholders only.
- The same build runs anywhere: this is the "config in the environment" rule of twelve-factor apps. Nothing about the environment is baked into the code, except in the frontend, where Vite writes `VITE_*` variables into the bundle at build time and so only public values may use that prefix.

## Alternatives considered
- **Upload a `.env` file to the host:** puts a secret file where it can be read by anyone with access to the build, and makes the repository the source of truth for secrets.
- **Commit encrypted secrets:** more machinery and a key to protect, for a small demo.
- **A secrets manager:** the right answer at a larger scale; not available on the free tiers used here.
- **`NODE_ENV` as the only switch:** it is the switch for the stricter checks ([040](040-production-config-fails-fast.md)), but it does not carry the secrets.

## Consequences
- The build command is `npm ci --omit=dev`, because Render sets `NODE_ENV=production` at run time only (its documentation), and the test tools are not needed to run the API. The CI workflow still installs everything.
- `sync: false` values are asked for only when a Blueprint is first created; a variable added later must be added by hand in the dashboard (Render documentation).
- The frontend's production build refuses to finish without a valid `VITE_API_URL` and a real Turnstile site key (`npm run build:prod`); CI and local builds use `npm run build` (mode `ci`), which does not check, because they are never deployed. The cost: two build commands to remember, and Vercel's command comes from `vercel.json`.
- A missing variable shows up as a failed start with a clear message, which the first deploy is expected to do.
