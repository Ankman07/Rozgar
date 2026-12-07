// Runs when no route matched.
export const notFound = (req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
};

// Turns thrown errors into JSON responses with a sensible status code.
export const errorHandler = (err, req, res, next) => {
  if (err.name === 'ValidationError') {
    // Schema rules failed (e.g. a required field is missing).
    const message = Object.values(err.errors).map((e) => e.message).join(', ');
    return res.status(400).json({ error: message });
  }
  if (err.name === 'CastError') {
    // e.g. /api/laborers/not-an-id. The value is left out: echoing it would put whatever a caller sent into the response.
    return res.status(400).json({ error: `Invalid ${err.path}` });
  }
  if (err.code === 11000) {
    // A unique index rejected the write (e.g. applying to the same job twice).
    const fields = Object.keys(err.keyValue ?? {}).join(' + ');
    return res.status(409).json({ error: `Already exists: a record with the same ${fields} is already saved` });
  }
  if (err.type === 'entity.too.large') {
    // The body is over the express.json limit (see app.js).
    return res.status(413).json({ error: 'Request body is too large' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }
  // The client gets only the generic message. The log gets the error and the request id (also sent to the client
  // in X-Request-Id), so a report from a user can be matched to this line. The request itself (body, headers,
  // query) is deliberately not logged.
  console.error(JSON.stringify({ level: 'error', requestId: res.locals.requestId ?? null, name: err?.name, message: err?.message, stack: err?.stack }));
  res.status(500).json({ error: 'Something went wrong' });
};
