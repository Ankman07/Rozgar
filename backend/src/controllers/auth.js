import Contractor from '../models/Contractor.js';
import Laborer from '../models/Laborer.js';
import User from '../models/User.js';
import { hashPassword, verifyPassword } from '../utils/passwords.js';
import { signToken } from '../utils/tokens.js';

const PROFILE_MODELS = { laborer: Laborer, contractor: Contractor };
const PROFILE_MODEL_NAMES = { laborer: 'Laborer', contractor: 'Contractor' };

// What a client may see of a user. The password hash is never selected, and nothing else sensitive is here.
const publicUser = (user) => ({ id: user._id, email: user.email, role: user.role, profile: user.profile });

const sessionFor = (user) => ({ token: signToken({ sub: user._id, role: user.role }), user: publicUser(user) });

// POST /api/auth/register  { email, password, role, profile } -> 201 + { token, user }
// Errors: 400 validation (see middleware/validate.js), 409 email taken. `role: 'admin'` is refused by the schema.
export const register = async (req, res) => {
  const { email, password, role, profile } = req.body;

  // Cheap early answer for the normal case. It is not the guard: two simultaneous requests can both pass it.
  // The unique index on User.email is the final guard.
  if (await User.exists({ email })) return res.status(409).json({ error: 'Email is already registered' });

  const passwordHash = await hashPassword(password);

  // There are no transactions here, so create the profile first and undo it if creating the user fails.
  // The limit: a crash between the two steps can leave a profile that no user points at.
  const profileDoc = await PROFILE_MODELS[role].create(profile);
  let user;
  try {
    user = await User.create({ email, passwordHash, role, profileModel: PROFILE_MODEL_NAMES[role], profile: profileDoc._id });
  } catch (err) {
    await PROFILE_MODELS[role].deleteOne({ _id: profileDoc._id }); // deleteOne skips the cascade hooks on purpose
    throw err; // a duplicate email becomes a 409 in the error middleware
  }

  res.status(201).json(sessionFor(user));
};

// POST /api/auth/login  { email, password } -> 200 + { token, user }, or 401
// An unknown email and a wrong password give the identical response, and take about the same time
// because verifyPassword compares against a dummy hash when there is no user.
export const login = async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');

  if (!(await verifyPassword(password, user?.passwordHash))) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  res.json(sessionFor(user));
};

// GET /api/auth/me -> 200 + { user, profile }. requireAuth has already set req.user.
// The caller is the owner of the profile, so a contractor also gets their PAN here (it is select:false elsewhere).
export const me = async (req, res) => {
  const { user } = req;
  let profile = null;
  if (user.role !== 'admin') {
    const query = PROFILE_MODELS[user.role].findById(user.profile);
    profile = await (user.role === 'contractor' ? query.select('+pan') : query);
  }
  res.json({ user: publicUser(user), profile });
};
