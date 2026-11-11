// validate(schema) runs a zod schema on req.body before the handler.
// Bad input -> 400 { error, details: [{ field, message }] }. Good input replaces req.body with the parsed
// result, so unknown fields are already dropped and handlers can trust what is left.
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) {
    const details = result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }));
    return res.status(400).json({ error: 'Validation failed', details });
  }
  req.body = result.data;
  next();
};
