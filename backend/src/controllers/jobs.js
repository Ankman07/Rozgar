import Contractor from '../models/Contractor.js';
import Job from '../models/Job.js';

// The fields of a contractor that are safe to show next to a job. PAN and contact details stay private.
export const CONTRACTOR_PUBLIC_FIELDS = 'companyName operationalLocation';

// GET /api/contractors/:contractorId/jobs -> 200 + that contractor's jobs (newest first), or 404.
// A bad id throws a CastError, which the error middleware turns into a 400.
export const listByContractor = async (req, res) => {
  const contractor = await Contractor.exists({ _id: req.params.contractorId });
  if (!contractor) return res.status(404).json({ error: 'Contractor not found' });

  const jobs = await Job.find({ postedBy: req.params.contractorId })
    .sort({ createdAt: -1 })
    .populate({ path: 'postedBy', select: CONTRACTOR_PUBLIC_FIELDS });
  res.json(jobs);
};
