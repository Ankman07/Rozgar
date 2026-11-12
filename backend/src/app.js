import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import applicationRouter from './routes/applicationRouter.js';
import authRouter from './routes/authRouter.js';
import { contractorRouter, jobRouter, laborerRouter } from './routes/resources.js';
import { listByContractor } from './controllers/jobs.js';
import { optionalAuth } from './middleware/auth.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';
import { validateQuery } from './middleware/validate.js';
import { ownerJobsSchema } from './validation/querySchemas.js';

const app = express();

// Only the listed browser origins may call the API from a page (the Vite dev server by default).
const allowedOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((origin) => origin.trim());

app.use(helmet()); // safe default security headers
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '10kb' })); // parse JSON bodies; nothing in this app needs more than 10 KB

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRouter); // register, login, me

// The CRUD routes of each resource, with their guards and writable fields (see routes/resources.js).
app.use('/api/laborers', laborerRouter);
app.use('/api/contractors', contractorRouter);
// Nested: jobs of one contractor. Public (open jobs); the owner, if logged in, may also see closed ones.
app.get('/api/contractors/:contractorId/jobs', optionalAuth, validateQuery(ownerJobsSchema), listByContractor);
app.use('/api/jobs', jobRouter);
app.use('/api', applicationRouter); // applications: nested under jobs and laborers, flat for update/delete

app.use(notFound);
app.use(errorHandler);

export default app;
