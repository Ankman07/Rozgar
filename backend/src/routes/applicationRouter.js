import { Router } from 'express';
import { apply, listForJob, listForLaborer, updateStatus, remove } from '../controllers/applications.js';

// Mounted at /api. Creating and listing are nested under the parent because an application cannot
// exist without a job; update and delete are flat because the application id already identifies it.
const applicationRouter = Router();

applicationRouter.post('/jobs/:jobId/applications', apply);
applicationRouter.get('/jobs/:jobId/applications', listForJob);
applicationRouter.get('/laborers/:laborerId/applications', listForLaborer);
applicationRouter.patch('/applications/:id', updateStatus);
applicationRouter.delete('/applications/:id', remove);

export default applicationRouter;
