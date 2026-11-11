import Application from '../models/Application.js';
import Job from '../models/Job.js';

// "Who owns this record?" loaders for requireOwner (middleware/auth.js). Each returns the id of the owning
// profile, or undefined when the record does not exist. A malformed id throws a CastError, which is a 400.

// The record IS the profile, so the id in the URL is the owner's id. (No lookup: a stranger gets 403 either way.)
export const profileFromId = (req) => req.params.id;
export const laborerFromParam = (req) => req.params.laborerId;

export const jobOwner = async (req) => (await Job.findById(req.params.id).select('postedBy'))?.postedBy;
export const jobOwnerFromJobId = async (req) => (await Job.findById(req.params.jobId).select('postedBy'))?.postedBy;

// An application belongs to the laborer who made it, and is reviewed by the contractor who owns its job.
export const applicationLaborer = async (req) => (await Application.findById(req.params.id).select('laborer'))?.laborer;
export const applicationJobOwner = async (req) =>
  (await Application.findById(req.params.id).populate({ path: 'job', select: 'postedBy' }))?.job?.postedBy;
