import express from 'express';
import cors from 'cors';
import crudRouter from './routes/crudRouter.js';
import Laborer from './models/Laborer.js';
import Contractor from './models/Contractor.js';
import Job from './models/Job.js';
import applicationRouter from './routes/applicationRouter.js';
import { listByContractor, CONTRACTOR_PUBLIC_FIELDS } from './controllers/jobs.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

const app = express();

app.use(cors()); // allow the React dev server to call the API
app.use(express.json()); // parse JSON request bodies into req.body

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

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
