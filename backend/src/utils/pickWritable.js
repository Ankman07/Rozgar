// Copies only the allowed fields from a request body (mass assignment protection).
// Anything not on the list is dropped. Of the values, only these are kept:
//   - a string, number or boolean,
//   - an array of those (for example a job's skills),
//   - a plain object whose values are those and whose keys are ordinary names (for example a job's pay).
// Anything deeper, null, or an object with a key like "$ne" is dropped: such a value could otherwise slip a
// database operator into an update. `__proto__` and similar keys are ignored because they are never allowlisted,
// and are also refused inside objects.
const isPrimitive = (value) => typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const isPlainObject = (value) => {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const isSafeKey = (key) => !key.startsWith('$') && !key.includes('.') && !FORBIDDEN_KEYS.has(key);

const isSafeValue = (value) => {
  if (isPrimitive(value)) return true;
  if (Array.isArray(value)) return value.every(isPrimitive);
  if (isPlainObject(value)) return Object.entries(value).every(([key, inner]) => isSafeKey(key) && isPrimitive(inner));
  return false;
};

export const pickWritable = (body, fields) => {
  const picked = {};
  if (body === null || typeof body !== 'object') return picked;

  for (const field of fields) {
    if (Object.hasOwn(body, field) && isSafeValue(body[field])) picked[field] = body[field];
  }
  return picked;
};
