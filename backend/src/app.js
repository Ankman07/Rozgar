import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import crudRouter from './routes/crudRouter.js';
import Laborer from './models/Laborer.js';
import Contractor from './models/Contractor.js';
import Job from './models/Job.js';
import applicationRouter from './routes/applicationRouter.js';
import authRouter from './routes/authRouter.js';
import { listByContractor, CONTRACTOR_PUBLIC_FIELDS } from './controllers/jobs.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();

// Only the listed browser origins may call the API from a page (the Vite dev server by default).
const allowedOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((origin) => origin.trim());

app.use(helmet()); // safe default security headers
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '10kb' })); // parse JSON bodies; nothing in this app needs more than 10 KB

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRouter); // register, login, me

// Each resource gets the five REST routes: GET /, GET /:id, POST /, PATCH /:id, DELETE /:id
app.use('/api/laborers', crudRouter(Laborer));
app.use('/api/contractors', crudRouter(Contractor));
app.get('/api/contractors/:contractorId/jobs', listByContractor); // nested: jobs of one contractor
// Jobs show who posted them, but only the public contractor fields.
app.use('/api/jobs', crudRouter(Job, { populate: { path: 'postedBy', select: CONTRACTOR_PUBLIC_FIELDS } }));
app.use('/api', applicationRouter); // applications: nested under jobs and laborers, flat for update/delete

app.use(notFound);
app.use(errorHandler);

export default app;
