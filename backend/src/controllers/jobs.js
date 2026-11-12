import Contractor from '../models/Contractor.js';
import Job from '../models/Job.js';
import { buildJobQuery } from '../utils/jobQuery.js';
import { pageEnvelope, parsePagination } from '../utils/paginate.js';

// The fields of a contractor that are safe to show next to a job. PAN and contact details stay private.
export const CONTRACTOR_PUBLIC_FIELDS = 'companyName operationalLocation';

// Runs one page of a job search and wraps it as { data, page, limit, total, totalPages }.
// req.parsedQuery was validated by validateQuery (see validation/querySchemas.js).
const searchJobs = async (params, { isOwner, extraFilter = {} }, res) => {
  const { filter, sort, projection } = buildJobQuery(params, { isOwner });
  Object.assign(filter, extraFilter);
  const pagination = parsePagination(params);

  // The page and the total are separate queries. countDocuments is not free on a large filtered set.
  const [data, total] = await Promise.all([
    Job.find(filter, projection)
      .sort(sort)
      .skip(pagination.skip)
      .limit(pagination.limit)
      .populate({ path: 'postedBy', select: CONTRACTOR_PUBLIC_FIELDS })
      .lean(),
    Job.countDocuments(filter),
  ]);

  // A page past the end is not an error: data is empty and total still says how many jobs match.
  res.json(pageEnvelope(data, total, pagination));
};

// GET /api/jobs?q=&location=&skill=&minPay=&maxPay=&period=&sort=&page=&limit=
// Public: open jobs only.
export const listJobs = (req, res) => searchJobs(req.parsedQuery, { isOwner: false }, res);

// GET /api/contractors/:contractorId/jobs  (same parameters, plus status=open|closed|all)
// Anyone sees the contractor's open jobs. Only that contractor can ask for closed jobs or all of them.
// A bad id throws a CastError, which the error middleware turns into a 400.
export const listByContractor = async (req, res) => {
  const { contractorId } = req.params;
  if (!(await Contractor.exists({ _id: contractorId }))) return res.status(404).json({ error: 'Contractor not found' });

  const isOwner = req.user?.role === 'contractor' && String(req.user.profile) === contractorId;
  return searchJobs(req.parsedQuery, { isOwner, extraFilter: { postedBy: contractorId } }, res);
};
