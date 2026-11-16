import { randomUUID } from 'node:crypto';

// One JSON line per request, written when the response is finished:
//   { time, requestId, method, path, status, durationMs, cache }
// and nothing else. That is the whole point: a log is read by more people and kept longer than the database, so it
// must never contain what the database protects. Not logged, on purpose: the query string (a token could be in it),
// the request body (passwords, identity numbers, emails), any header (Authorization), or the client's address.
// `cache` is the X-Cache value (HIT, MISS, BYPASS) when the response has one.
//
// The request id is also sent back as X-Request-Id, so a user can quote it and a log line can be found.
// `write` receives the line; with no `write` the id is still set but nothing is logged.
export const createRequestLogger = ({ write = null, now = () => performance.now() } = {}) => (req, res, next) => {
  const requestId = randomUUID();
  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  if (write) {
    const started = now();
    res.once('finish', () => {
      write(
        JSON.stringify({
          time: new Date().toISOString(),
          requestId,
          method: req.method,
          path: req.originalUrl.split('?')[0], // without the query string
          status: res.statusCode,
          durationMs: Math.round(now() - started),
          cache: res.getHeader('X-Cache') ?? null,
        })
      );
    });
  }
  next();
};
