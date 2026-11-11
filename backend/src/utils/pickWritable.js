// Copies only the allowed fields from a request body (mass assignment protection).
// Anything not on the list is dropped, and so is any value that is not a plain string, number or boolean:
// an object such as {"$ne": null} could otherwise slip a query operator into a database call.
// `__proto__` and other special keys are ignored simply because they are never on an allowlist.
export const pickWritable = (body, fields) => {
  const picked = {};
  if (body === null || typeof body !== 'object') return picked;

  for (const field of fields) {
    if (!Object.hasOwn(body, field)) continue;
    const value = body[field];
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      picked[field] = value;
    }
  }
  return picked;
};
