import User from '../models/User.js';
import { verifyToken } from '../utils/tokens.js';

// Authentication: "who are you?". Every failure answers 401 with the same generic message, so a caller
// cannot tell a malformed token from an expired one or from a deleted user. The real reason is kept in
// res.locals.authFailure for logging and tests.
const deny = (res, reason) => {
  res.locals.authFailure = reason;
  return res.status(401).json({ error: 'Authentication required' });
};

// Reads "Authorization: Bearer <token>", verifies it, loads the user and sets req.user.
// The user is loaded from the database on every request (one indexed query), so a deleted user or a
// changed role takes effect at once. A token-only check could not do that before the token expires.
export const requireAuth = async (req, res, next) => {
  const [scheme, token, ...rest] = (req.get('Authorization') ?? '').split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) return deny(res, 'missing or malformed header');

  let claims;
  try {
    claims = verifyToken(token);
  } catch (err) {
    return deny(res, err.name); // e.g. TokenExpiredError, JsonWebTokenError
  }

  // The role in the token is never trusted for decisions: the stored user is the source of truth.
  const user = await User.findById(claims.sub).catch(() => null); // a malformed `sub` is just "no user"
  if (!user) return deny(res, 'user no longer exists');

  req.user = user;
  next();
};

// Authorization: "are you allowed to do this?". The caller is known (requireAuth) but may not be permitted: 403.
const forbid = (res) => res.status(403).json({ error: 'You are not allowed to do this' });

// Allows only the listed roles. Admin is not implied: list it when admins may do the thing.
export const requireRole =
  (...roles) =>
  (req, res, next) =>
    roles.includes(req.user.role) ? next() : forbid(res);

// Ownership check. `loadOwnerId(req)` returns the id of the profile that owns the record (undefined if the
// record does not exist, which gives 404). The caller must be that owner. With `allowAdmin`, an admin passes
// too. This is the one place that decides "owner, or admin", so the rule is not repeated in every handler.
export const requireOwner =
  (loadOwnerId, { allowAdmin = false } = {}) =>
  async (req, res, next) => {
    const ownerId = await loadOwnerId(req);
    if (ownerId === undefined || ownerId === null) return res.status(404).json({ error: 'Not found' });

    const isOwner = Boolean(req.user.profile) && String(ownerId) === String(req.user.profile);
    const isAdmin = allowAdmin && req.user.role === 'admin';
    return isOwner || isAdmin ? next() : forbid(res);
  };
