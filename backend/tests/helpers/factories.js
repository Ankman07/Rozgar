import bcrypt from 'bcryptjs';
import Application from '../../src/models/Application.js';
import Contractor from '../../src/models/Contractor.js';
import Job from '../../src/models/Job.js';
import Laborer from '../../src/models/Laborer.js';
import User from '../../src/models/User.js';
import { signToken } from '../../src/utils/tokens.js';

// Small factories that create documents straight through the models.
//
// Trade-off, stated plainly: this is much faster than going through the API (no HTTP, and a cost-4 bcrypt hash
// instead of the real cost-12 one), but it skips every rule that lives in the API layer (the zod schemas, the
// allowlists, the role checks). So tests ABOUT those rules create their data through the real endpoints
// (registerAs in auth.js), and tests that only need "a job exists" use these.

export const PASSWORD = 'correct horse';
// A valid bcrypt hash of PASSWORD at the lowest cost, computed once per test file. Login accepts any bcrypt cost.
let passwordHash;
const hashOnce = () => (passwordHash ??= bcrypt.hash(PASSWORD, 4));

let counter = 0;
const next = () => (counter += 1);

export const makeLaborer = (overrides = {}) => Laborer.create({ name: `Test Laborer ${next()}`, currentLocation: 'Pune', ...overrides });

export const makeContractor = (overrides = {}) =>
  Contractor.create({
    companyName: `Acme Builders ${next()}`,
    businessType: 'Construction',
    contactDetails: '9876543210',
    pan: 'ABCDE1234F',
    operationalLocation: 'Pune',
    ...overrides,
  });

// `contractor` is a Contractor document or its id.
export const makeJob = (contractor, overrides = {}) =>
  Job.create({
    title: `Welder needed ${next()}`,
    description: 'Arc welding on a building site',
    skills: ['welding'],
    pay: { min: 500, max: 700, period: 'day' },
    location: 'Pune',
    postedBy: contractor._id ?? contractor,
    ...overrides,
  });

export const makeApplication = (laborer, job, overrides = {}) =>
  Application.create({ laborer: laborer._id ?? laborer, job: job._id ?? job, ...overrides });

// A profile, a login and a token, created directly. Returns { user, profile, email, password, token }.
// role 'admin' has no profile (admins are made by hand in real life).
export const makeAccount = async (role, { email = `user${next()}@example.com`, profile: profileOverrides = {} } = {}) => {
  let profile = null;
  if (role === 'laborer') profile = await makeLaborer(profileOverrides);
  if (role === 'contractor') profile = await makeContractor(profileOverrides);

  const user = await User.create({
    email,
    passwordHash: await hashOnce(),
    role,
    profileModel: profile ? (role === 'laborer' ? 'Laborer' : 'Contractor') : undefined,
    profile: profile?._id,
  });
  return { user, profile, email, password: PASSWORD, token: signToken({ sub: user._id, role }) };
};
