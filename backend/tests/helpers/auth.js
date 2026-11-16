import { PASSWORD } from './factories.js';

// What a valid registration body looks like for a role. `overrides` replaces top-level fields, `profile` is merged.
export const registrationBody = (role, { profile = {}, ...overrides } = {}) => ({
  email: `new-${role}-${Math.random().toString(36).slice(2, 8)}@example.com`,
  password: PASSWORD,
  role,
  profile:
    role === 'laborer'
      ? { name: 'Ravi Kumar', currentLocation: 'Pune', ...profile }
      : { companyName: 'Acme Builders', businessType: 'Construction', contactDetails: '9876543210', ...profile },
  turnstileToken: 'test-token', // the apps under test use a fake verifier that accepts it
  ...overrides,
});

// Registers through the REAL endpoint (zod, hashing, profile and user creation, all of it).
// `api` is `request(app)` from supertest. Returns the response and the credentials that were used.
export const registerAs = async (api, role, overrides = {}) => {
  const body = registrationBody(role, overrides);
  const response = await api.post('/api/auth/register').send(body);
  return { response, body, email: body.email, password: body.password, token: response.body.token, user: response.body.user };
};

// Logs in through the REAL endpoint and returns the token.
export const loginAs = async (api, { email, password }) => {
  const response = await api.post('/api/auth/login').send({ email, password, turnstileToken: 'test-token' });
  if (response.status !== 200) throw new Error(`loginAs: expected 200, got ${response.status} ${JSON.stringify(response.body)}`);
  return response.body.token;
};

// Supertest requests that carry a login: authed(api, token).get('/api/auth/me'). Pass token null for anonymous.
export const authed = (api, token) => {
  const withToken = (test) => (token ? test.set('Authorization', `Bearer ${token}`) : test);
  return {
    get: (url) => withToken(api.get(url)),
    post: (url) => withToken(api.post(url)),
    patch: (url) => withToken(api.patch(url)),
    delete: (url) => withToken(api.delete(url)),
  };
};
