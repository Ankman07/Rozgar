import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import applicationRouter from './routes/applicationRouter.js';
import createAuthRouter from './routes/authRouter.js';
import { contractorRouter, jobRouter, laborerRouter } from './routes/resources.js';
import { listByContractor } from './controllers/jobs.js';
import { optionalAuth } from './middleware/auth.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { parseTrustProxy } from './middleware/rateLimiters.js';
import { createRequestLogger } from './middleware/requestLogger.js';
import { validateQuery } from './middleware/validate.js';
import { ownerJobsSchema } from './validation/querySchemas.js';

// mongoose.connection.readyState is 1 when connected. (0 disconnected, 2 connecting, 3 disconnecting.)
const databaseIsConnected = () => mongoose.connection.readyState === 1;

// The composition root: builds the Express app from the collaborators it is given.
//   limiters         the four rate limiters (see middleware/rateLimiters.js), with real or test limits
//   verifyTurnstile  the function that checks a captcha token (services/turnstile.js, or a fake in tests)
//   corsOrigin       the allowed browser origins, comma-separated (CORS_ORIGIN by default)
//   trustProxy       how many reverse proxies are in front of the API (TRUST_PROXY by default)
//   isDatabaseReady  says whether the database connection is up (used by /api/ready); the real connection by default
//   requestLog       a function that receives one JSON line per request (see middleware/requestLogger.js); none by default
// server.js is the only place that builds the real ones. Tests call this same function with fakes, so what they
// exercise is the same wiring production uses. (The cache is wired the same way: server.js and tests both call
// initCache from cache/index.js, because the model hooks need it too.)
export const createApp = ({
  limiters,
  verifyTurnstile,
  corsOrigin = process.env.CORS_ORIGIN,
  trustProxy = process.env.TRUST_PROXY,
  isDatabaseReady = databaseIsConnected,
  requestLog = null,
} = {}) => {
  if (!limiters || !verifyTurnstile) throw new Error('createApp needs { limiters, verifyTurnstile }');

  const app = express();

  // How many reverse proxies are in front of the API (TRUST_PROXY, a number of hops; off by default). It decides
  // what req.ip is, and so who the rate limiter thinks a client is. See rateLimiters.js. Phase 8 must set it
  // correctly for the host.
  app.set('trust proxy', parseTrustProxy(trustProxy));

  // First, so every request gets an id and a log line, including the ones a later middleware refuses.
  app.use(createRequestLogger({ write: requestLog }));

  // Only the listed browser origins may call the API from a page (the Vite dev server by default).
  const allowedOrigins = (corsOrigin ?? 'http://localhost:5173').split(',').map((origin) => origin.trim());

  app.use(helmet()); // safe default security headers
  app.use(
    cors({
      origin: allowedOrigins,
      // A page on another origin can only read these response headers if they are listed here.
      exposedHeaders: ['Retry-After', 'RateLimit', 'RateLimit-Policy', 'X-Cache'],
    })
  );

  // The platform's probes. They come BEFORE the rate limiter on purpose: a probe every few seconds would otherwise
  // use up the limiter's allowance for the platform's address, and, with a hosted Redis, send a command to it for
  // every probe and eat the free quota. Both answers are tiny and reveal nothing, so there is nothing to protect.
  //
  // Liveness: "is the process up?" It must NOT look at the database: if it did, a database hiccup would make the
  // platform restart a healthy process, which fixes nothing and turns a blip into an outage.
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  // Readiness: "can this instance serve traffic?" Here the database does matter. Redis does not (the cache fails
  // open), so it is not checked. 200 or 503, and only the status: no hostnames, versions or error messages.
  app.get('/api/ready', (req, res) => {
    if (isDatabaseReady()) return res.json({ status: 'ready' });
    return res.status(503).json({ status: 'not_ready' });
  });

  // The general limit comes before body parsing and login checks, so a rejected request costs almost nothing.
  app.use('/api', limiters.api);
  app.use(express.json({ limit: '10kb' })); // parse JSON bodies; nothing in this app needs more than 10 KB

  app.use('/api/auth', createAuthRouter({ limiters, verifyTurnstile })); // register, login, me

  // The CRUD routes of each resource, with their guards and writable fields (see routes/resources.js).
  app.use('/api/laborers', laborerRouter);
  app.use('/api/contractors', contractorRouter);
  // Nested: jobs of one contractor. Public (open jobs); the owner, if logged in, may also see closed ones.
  app.get('/api/contractors/:contractorId/jobs', optionalAuth, validateQuery(ownerJobsSchema), listByContractor);
  app.use('/api/jobs', jobRouter);
  app.use('/api', applicationRouter); // applications: nested under jobs and laborers, flat for update/delete

  app.use(notFound);
  app.use(errorHandler);

  return app;
};
