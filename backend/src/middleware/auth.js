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
