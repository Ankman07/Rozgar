import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import applicationRouter from '../../src/routes/applicationRouter.js';
import createAuthRouter from '../../src/routes/authRouter.js';
import { contractorRouter, jobRouter, laborerRouter } from '../../src/routes/resources.js';
import { buildTestApp } from '../helpers/app.js';
import { authed } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';
import { ROUTE_TABLE } from '../helpers/routeTable.js';
import { buildWorld, CALLER_LABELS, CALLERS, tokenOf } from '../helpers/world.js';

// The most important group: who may call what. The table (helpers/routeTable.js) has one row per route, and each
// row states the status every kind of caller must get. One test per row and caller, named like a sentence, for
// example "PATCH /api/jobs/:id › 403 for contractor B".

let api;
beforeEach(async () => {
  await clearDatabase();
  ({ api } = buildTestApp());
});

for (const row of ROUTE_TABLE.filter((entry) => entry.exists !== false)) {
  describe(`${row.method} ${row.pattern}`, () => {
    for (const caller of CALLERS) {
      const expected = row.expected[caller];
      it(`${expected} for ${CALLER_LABELS[caller]}`, async () => {
        const world = await buildWorld();
        const { url, body } = row.request(world);
        let call = authed(api, tokenOf(world, caller))[row.method.toLowerCase()](url);
        if (body) call = call.send(body);
        const response = await call;

        expect(response.status, JSON.stringify(response.body)).toBe(expected);
        // A refusal says why in the same words every time, and carries no data.
        if (expected === 401) expect(response.body).toEqual({ error: 'Authentication required' });
        if (expected === 403) expect(response.body).toEqual({ error: 'You are not allowed to do this' });
      });
    }
  });
}

describe('routes that must not exist', () => {
  for (const row of ROUTE_TABLE.filter((entry) => entry.exists === false)) {
    it(`${row.method} ${row.pattern} › 404 for everyone (the route is disabled)`, async () => {
      const world = await buildWorld();
      for (const caller of CALLERS) {
        const { url, body } = row.request(world);
        const response = await authed(api, tokenOf(world, caller))[row.method.toLowerCase()](url).send(body ?? {});
        expect(response.status, `as ${CALLER_LABELS[caller]}`).toBe(404);
      }
    });
  }
});

describe('the route table covers every route the app defines', () => {
  // Reads the real route definitions, so adding a route without deciding who may call it fails this test.
  const routesOf = (router, prefix) =>
    router.stack
      .filter((layer) => layer.route)
      .flatMap((layer) => Object.keys(layer.route.methods).map((method) => `${method.toUpperCase()} ${prefix}${layer.route.path === '/' ? '' : layer.route.path}`));

  it('has a row for each route, and no row for a route that is not there', () => {
    const passThrough = (req, res, next) => next();
    const limiters = { api: passThrough, register: passThrough, loginIp: passThrough, loginFailed: passThrough };
    const verifyTurnstile = async () => ({ ok: true });
    const app = createApp({ limiters, verifyTurnstile });

    const defined = [
      ...routesOf(laborerRouter, '/api/laborers'),
      ...routesOf(contractorRouter, '/api/contractors'),
      ...routesOf(jobRouter, '/api/jobs'),
      ...routesOf(applicationRouter, '/api'),
      ...routesOf(createAuthRouter({ limiters, verifyTurnstile }), '/api/auth'),
      ...routesOf(app.router, ''), // the routes defined directly on the app: health, and a contractor's job list
    ].sort();

    const tabled = ROUTE_TABLE.filter((row) => row.exists !== false).map((row) => `${row.method} ${row.pattern}`).sort();
    expect(tabled).toEqual(defined);

    // And the app mounts exactly the five routers listed above. A new router has to be added to this test.
    expect(app.router.stack.filter((layer) => layer.name === 'router')).toHaveLength(5);
  });
});
