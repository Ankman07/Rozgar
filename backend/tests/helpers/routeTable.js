// Every route of the API, and the status each kind of caller must get (see world.js for who they are).
// Read from the route definitions in src/routes/ and src/app.js: authorization.test.js fails if a route exists
// that is not in this table, so a new route cannot be added without deciding who may call it.
//
// `request(world)` builds the URL and body for the route. `expected` gives the status for each caller.
// A "403" for an admin is deliberate where the code does not let admins do that (for example edit a job).
// Rows with exists: false are routes that are switched off on purpose.

const allow = (status) => ({ anonymous: 401, laborerX: status, laborerY: status, contractorA: status, contractorB: status, admin: status });
const publicRoute = (status) => ({ anonymous: status, laborerX: status, laborerY: status, contractorA: status, contractorB: status, admin: status });
const jobBody = { title: 'Mason wanted', description: 'Brick work for a new house', skills: ['masonry'], pay: { min: 400, max: 600, period: 'day' }, location: 'Delhi' };

export const ROUTE_TABLE = [
  // Public
  { method: 'GET', pattern: '/api/health', request: () => ({ url: '/api/health' }), expected: publicRoute(200) },
  { method: 'GET', pattern: '/api/ready', request: () => ({ url: '/api/ready' }), expected: publicRoute(200) },
  { method: 'POST', pattern: '/api/auth/register', request: () => ({ url: '/api/auth/register', body: {} }), expected: publicRoute(400) }, // empty body: reaches validation, so it is public
  { method: 'POST', pattern: '/api/auth/login', request: () => ({ url: '/api/auth/login', body: {} }), expected: publicRoute(400) },
  { method: 'GET', pattern: '/api/auth/me', request: () => ({ url: '/api/auth/me' }), expected: allow(200) },

  // Laborers: the profile is private to its owner (and admins can read and delete)
  { method: 'GET', pattern: '/api/laborers', request: () => ({ url: '/api/laborers' }), expected: { ...allow(403), admin: 200 } },
  { method: 'GET', pattern: '/api/laborers/:id', request: (w) => ({ url: `/api/laborers/${w.laborerX.profile._id}` }), expected: { ...allow(403), laborerX: 200, admin: 200 } },
  { method: 'PATCH', pattern: '/api/laborers/:id', request: (w) => ({ url: `/api/laborers/${w.laborerX.profile._id}`, body: { name: 'Renamed' } }), expected: { ...allow(403), laborerX: 200 } },
  { method: 'DELETE', pattern: '/api/laborers/:id', request: (w) => ({ url: `/api/laborers/${w.laborerX.profile._id}` }), expected: { ...allow(403), laborerX: 204, admin: 204 } },
  { method: 'POST', pattern: '/api/laborers', exists: false, request: () => ({ url: '/api/laborers', body: { name: 'x', currentLocation: 'y' } }), expected: publicRoute(404) },

  // Contractors
  { method: 'GET', pattern: '/api/contractors', request: () => ({ url: '/api/contractors' }), expected: { ...allow(403), admin: 200 } },
  { method: 'GET', pattern: '/api/contractors/:id', request: (w) => ({ url: `/api/contractors/${w.contractorA.profile._id}` }), expected: { ...allow(403), contractorA: 200, admin: 200 } },
  { method: 'PATCH', pattern: '/api/contractors/:id', request: (w) => ({ url: `/api/contractors/${w.contractorA.profile._id}`, body: { companyName: 'Renamed Co' } }), expected: { ...allow(403), contractorA: 200 } },
  { method: 'DELETE', pattern: '/api/contractors/:id', request: (w) => ({ url: `/api/contractors/${w.contractorA.profile._id}` }), expected: { ...allow(403), contractorA: 204, admin: 204 } },
  { method: 'POST', pattern: '/api/contractors', exists: false, request: () => ({ url: '/api/contractors', body: { companyName: 'x' } }), expected: publicRoute(404) },

  // Jobs: public to read, contractors to write, the owner to change, the owner or an admin to delete
  { method: 'GET', pattern: '/api/jobs', request: () => ({ url: '/api/jobs' }), expected: publicRoute(200) },
  { method: 'GET', pattern: '/api/jobs/:id', request: (w) => ({ url: `/api/jobs/${w.job._id}` }), expected: publicRoute(200) },
  { method: 'POST', pattern: '/api/jobs', request: () => ({ url: '/api/jobs', body: jobBody }), expected: { ...allow(403), contractorA: 201, contractorB: 201 } },
  { method: 'PATCH', pattern: '/api/jobs/:id', request: (w) => ({ url: `/api/jobs/${w.job._id}`, body: { title: 'New title' } }), expected: { ...allow(403), contractorA: 200 } },
  { method: 'DELETE', pattern: '/api/jobs/:id', request: (w) => ({ url: `/api/jobs/${w.job._id}` }), expected: { ...allow(403), contractorA: 204, admin: 204 } },
  { method: 'GET', pattern: '/api/contractors/:contractorId/jobs', request: (w) => ({ url: `/api/contractors/${w.contractorA.profile._id}/jobs` }), expected: publicRoute(200) },

  // Applications
  // Laborer X has already applied in the fixture, so X is allowed through the guards and then hits the duplicate rule (409).
  { method: 'POST', pattern: '/api/jobs/:jobId/applications', request: (w) => ({ url: `/api/jobs/${w.job._id}/applications`, body: { message: 'I can start Monday' } }), expected: { ...allow(403), laborerX: 409, laborerY: 201 } },
  { method: 'GET', pattern: '/api/jobs/:jobId/applications', request: (w) => ({ url: `/api/jobs/${w.job._id}/applications` }), expected: { ...allow(403), contractorA: 200, admin: 200 } },
  { method: 'GET', pattern: '/api/laborers/:laborerId/applications', request: (w) => ({ url: `/api/laborers/${w.laborerX.profile._id}/applications` }), expected: { ...allow(403), laborerX: 200, admin: 200 } },
  { method: 'PATCH', pattern: '/api/applications/:id', request: (w) => ({ url: `/api/applications/${w.application._id}`, body: { status: 'accepted' } }), expected: { ...allow(403), contractorA: 200 } },
  { method: 'DELETE', pattern: '/api/applications/:id', request: (w) => ({ url: `/api/applications/${w.application._id}` }), expected: { ...allow(403), laborerX: 204, admin: 204 } },
];
