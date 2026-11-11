import { Router } from 'express';
import { apply, listForJob, listForLaborer, updateStatus, remove } from '../controllers/applications.js';
import { requireAuth, requireOwner, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { applicationCreateSchema, applicationStatusSchema } from '../validation/schemas.js';
import { applicationJobOwner, applicationLaborer, jobOwnerFromJobId, laborerFromParam } from './ownership.js';

// Mounted at /api. Creating and listing are nested under the parent because an application cannot
// exist without a job; update and delete are flat because the application id already identifies it.
// Guards: authenticate, check the role, check ownership, then validate the body.
const applicationRouter = Router();

// A laborer applies. The applicant is the logged-in laborer, taken from the token.
applicationRouter.post('/jobs/:jobId/applications', requireAuth, requireRole('laborer'), validate(applicationCreateSchema), apply);

// Applicants of a job: only the contractor who posted it (or an admin).
applicationRouter.get('/jobs/:jobId/applications', requireAuth, requireOwner(jobOwnerFromJobId, { allowAdmin: true }), listForJob);

// A laborer's own applications (or an admin).
applicationRouter.get('/laborers/:laborerId/applications', requireAuth, requireOwner(laborerFromParam, { allowAdmin: true }), listForLaborer);

// Accept or reject: only the contractor who owns the job the application is for.
applicationRouter.patch('/applications/:id', requireAuth, requireRole('contractor'), requireOwner(applicationJobOwner), validate(applicationStatusSchema), updateStatus);

// Withdraw: only the laborer who made it (or an admin).
applicationRouter.delete('/applications/:id', requireAuth, requireOwner(applicationLaborer, { allowAdmin: true }), remove);

export default applicationRouter;
