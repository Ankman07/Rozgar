import Contractor from '../models/Contractor.js';
import Job from '../models/Job.js';
import Laborer from '../models/Laborer.js';
import { CONTRACTOR_PUBLIC_FIELDS, listJobs } from '../controllers/jobs.js';
import { requireAuth, requireOwner, requireRole } from '../middleware/auth.js';
import { validate, validateQuery } from '../middleware/validate.js';
import { jobSearchSchema } from '../validation/querySchemas.js';
import {
  contractorUpdateSchema,
  jobCreateSchema,
  jobUpdateSchema,
  laborerUpdateSchema,
} from '../validation/schemas.js';
import crudRouter from './crudRouter.js';
import { jobOwner, profileFromId } from './ownership.js';

// The generic CRUD router, configured per resource: who may call each route, and which fields a client may set.
// Guards run in order: authenticate, check the role, check ownership, then validate the body.
// Profiles (laborers and contractors) are created by POST /api/auth/register, so they have no create route.

const ownerOrAdmin = requireOwner(profileFromId, { allowAdmin: true });
const profileOwner = requireOwner(profileFromId);

export const laborerRouter = crudRouter(Laborer, {
  disable: ['create'],
  writable: { update: ['name', 'age', 'gender', 'contact', 'aadhaarLast4', 'education', 'skills', 'districtCode', 'currentLocation', 'language'] },
  guards: {
    list: [requireAuth, requireRole('admin')],
    getOne: [requireAuth, ownerOrAdmin],
    update: [requireAuth, profileOwner, validate(laborerUpdateSchema)],
    remove: [requireAuth, ownerOrAdmin],
  },
});

export const contractorRouter = crudRouter(Contractor, {
  disable: ['create'],
  writable: { update: ['companyName', 'businessType', 'contactDetails', 'pan', 'jobPosting', 'districtCode', 'operationalLocation'] },
  guards: {
    list: [requireAuth, requireRole('admin')],
    getOne: [requireAuth, ownerOrAdmin],
    update: [requireAuth, profileOwner, validate(contractorUpdateSchema)],
    remove: [requireAuth, ownerOrAdmin],
  },
});

// Jobs are public to read. They show who posted them, but only the public contractor fields.
export const jobRouter = crudRouter(Job, {
  populate: { path: 'postedBy', select: CONTRACTOR_PUBLIC_FIELDS },
  writable: {
    create: ['title', 'description', 'skills', 'pay', 'districtCode', 'location'],
    update: ['title', 'description', 'skills', 'pay', 'districtCode', 'location', 'status'],
  },
  // The owner comes from the verified token, never from the body.
  setOnCreate: (req) => ({ postedBy: req.user.profile }),
  // The list is a search: it takes query parameters, filters, sorts and pages (controllers/jobs.js).
  handlers: { list: listJobs },
  guards: {
    list: [validateQuery(jobSearchSchema)],
    create: [requireAuth, requireRole('contractor'), validate(jobCreateSchema)],
    update: [requireAuth, requireRole('contractor'), requireOwner(jobOwner), validate(jobUpdateSchema)],
    remove: [requireAuth, requireOwner(jobOwner, { allowAdmin: true })],
  },
});
