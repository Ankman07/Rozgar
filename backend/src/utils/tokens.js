import jwt from 'jsonwebtoken';

// A JWT is signed, not encrypted: anyone can read the payload, but nobody can change it without the secret.
// The payload is kept minimal: `sub` (the user id) and `role`.
const ALGORITHM = 'HS256';

// `options` exists so tests can sign a token that expires at once.
export const signToken = ({ sub, role }, options = {}) =>
  jwt.sign({ role }, process.env.JWT_SECRET, {
    algorithm: ALGORITHM,
    subject: String(sub),
    expiresIn: process.env.JWT_EXPIRES_IN ?? '1h',
    ...options,
  });

// Throws if the token is malformed, expired or signed with another secret. The algorithm is pinned, so a
// token that claims a different one (for example "none", meaning unsigned) is rejected instead of trusted.
export const verifyToken = (token) => jwt.verify(token, process.env.JWT_SECRET, { algorithms: [ALGORITHM] });
