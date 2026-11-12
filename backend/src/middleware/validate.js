const badRequest = (res, issues) => {
  const details = issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }));
  return res.status(400).json({ error: 'Validation failed', details });
};

// validate(schema) runs a zod schema on req.body before the handler.
// Bad input -> 400 { error, details: [{ field, message }] }. Good input replaces req.body with the parsed
// result, so unknown fields are already dropped and handlers can trust what is left.
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) return badRequest(res, result.error.issues);

  req.body = result.data;
  next();
};

// validateQuery(schema) does the same for the query string (?q=...&page=2). In Express 5 req.query is
// read-only, so the parsed result goes to req.parsedQuery instead.
export const validateQuery = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.query);
  if (!result.success) return badRequest(res, result.error.issues);

  req.parsedQuery = result.data;
  next();
};
