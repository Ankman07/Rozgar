import bcrypt from 'bcryptjs';

// bcrypt cost factor: each +1 doubles the work of one hash. It is a trade-off between how slow a
// login is for us and how slow each guess is for an attacker.
export const BCRYPT_COST = 12;

// bcrypt only uses the first 72 bytes of a password and silently ignores the rest, so longer
// passwords are rejected at validation time (see validation/fields.js) instead of being truncated.
export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_COST);

// A real hash of a throwaway password, computed once in the background. When the email is unknown we
// still compare against it, so an unknown email costs the same time as a wrong password and the
// response time does not reveal which emails are registered (user enumeration).
const dummyHash = bcrypt.hash('not-a-real-password', BCRYPT_COST);

// Resolves to true only when the password matches `hash`. Pass null or undefined for an unknown user.
export const verifyPassword = async (password, hash) => {
  const matches = await bcrypt.compare(password, hash ?? (await dummyHash));
  return Boolean(hash) && matches;
};
