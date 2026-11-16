import { beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp } from '../helpers/app.js';
import { authed } from '../helpers/auth.js';
import { clearDatabase } from '../helpers/db.js';
import { definedRoutes } from '../helpers/routes.js';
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
  it('has a row for each route, and no row for a route that is not there', () => {
    const { routes, mountedRouters } = definedRoutes();
    const tabled = ROUTE_TABLE.filter((row) => row.exists !== false).map((row) => `${row.method} ${row.pattern}`).sort();
    expect(tabled).toEqual(routes);
    expect(mountedRouters).toBe(5); // laborers, contractors, jobs, applications and auth
  });
});
