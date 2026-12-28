import Application from '../models/Application.js';
import Job from '../models/Job.js';
import Laborer from '../models/Laborer.js';

// Public laborer fields shown to a contractor reviewing applicants. Contact and Aadhaar stay private.
const LABORER_PUBLIC_FIELDS = 'name skills districtCode currentLocation';

// Bad ids throw a CastError, which the error middleware turns into a 400.
// Not-found cases are handled here and return 404.

// POST /api/jobs/:jobId/applications  { message? } -> 201 + application
// Errors: 404 job not found, 400 job closed, 409 already applied. Only a logged-in laborer reaches this handler.
export const apply = async (req, res) => {
  const job = await Job.findById(req.params.jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (job.status === 'closed') return res.status(400).json({ error: 'This job is closed' });

  // The applicant is the logged-in laborer, from the token. A `laborer` field in the body is ignored, so
  // nobody can apply on behalf of someone else. A repeat application hits the unique index (409).
  const application = await Application.create({ laborer: req.user.profile, job: job._id, message: req.body.message });
  res.status(201).json(application);
};

// GET /api/jobs/:jobId/applications -> 200 + applications with the laborer's public fields, or 404
export const listForJob = async (req, res) => {
  if (!(await Job.exists({ _id: req.params.jobId }))) return res.status(404).json({ error: 'Job not found' });

  const applications = await Application.find({ job: req.params.jobId })
    .sort({ createdAt: -1 })
    .populate({ path: 'laborer', select: LABORER_PUBLIC_FIELDS });
  res.json(applications);
};

// GET /api/laborers/:laborerId/applications -> 200 + applications with job info and company name, or 404
export const listForLaborer = async (req, res) => {
  if (!(await Laborer.exists({ _id: req.params.laborerId }))) {
    return res.status(404).json({ error: 'Laborer not found' });
  }

  // A populate inside a populate: the job, then the contractor who posted it.
  const applications = await Application.find({ laborer: req.params.laborerId })
    .sort({ createdAt: -1 })
    .populate({
      path: 'job',
      select: 'title districtCode location status postedBy',
      populate: { path: 'postedBy', select: 'companyName' },
    });
  res.json(applications);
};

// PATCH /api/applications/:id  { status } -> 200 + updated application
// Only status may change, and only to accepted or rejected. Anything else in the body is ignored.
export const updateStatus = async (req, res) => {
  const { status } = req.body;
  if (status !== 'accepted' && status !== 'rejected') {
    return res.status(400).json({ error: 'status must be "accepted" or "rejected"' });
  }

  const application = await Application.findByIdAndUpdate(req.params.id, { status }, { new: true, runValidators: true });
  if (!application) return res.status(404).json({ error: 'Application not found' });
  res.json(application);
};

// DELETE /api/applications/:id -> 204, or 404
export const remove = async (req, res) => {
  const application = await Application.findByIdAndDelete(req.params.id);
  if (!application) return res.status(404).json({ error: 'Application not found' });
  res.status(204).end();
};
