import { cache } from '../cache/index.js';
import { jobsListKey } from '../cache/keys.js';
import Contractor from '../models/Contractor.js';
import Job from '../models/Job.js';
import { buildJobQuery } from '../utils/jobQuery.js';
import { pageEnvelope, parsePagination } from '../utils/paginate.js';

// The fields of a contractor that are safe to show next to a job. PAN and contact details stay private.
export const CONTRACTOR_PUBLIC_FIELDS = 'companyName districtCode operationalLocation';

// Runs one page of a job search and returns { data, page, limit, total, totalPages }.
// `params` were validated by validateQuery (see validation/querySchemas.js).
const runSearch = async (params, { isOwner, extraFilter = {} }) => {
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
  return pageEnvelope(data, total, pagination);
};

// GET /api/jobs?q=&district=&nearby=&location=&skill=&minPay=&maxPay=&period=&sort=&page=&limit=
// Public: open jobs only, with only the public contractor fields. This is the one endpoint that is cached.
//
// It is safe to cache because the answer is the same for everyone: it depends only on the validated query
// and on the data. The route has no login step, and runSearch is called with isOwner false, so nothing about
// the caller can change it. (The owner's list below is NOT cached, because it depends on who is asking.)
//
// The cache key comes from the validated, canonical parameters plus the current cache version. The version is
// read BEFORE the database query, so a write that lands in between can only fill an entry under the old
// version, which nobody reads any more.
export const listJobs = async (req, res) => {
  const params = req.parsedQuery;
  const version = await cache.getVersion(); // null when Redis is off or unreachable

  const { value, cache: status } = await cache.wrap(
    jobsListKey(params, version ?? 0, cache.prefix),
    () => runSearch(params, { isOwner: false }),
    { bypass: version === null }
  );

  // HIT: from Redis. MISS: loaded from MongoDB and stored. BYPASS: Redis was off or unreachable.
  res.set('X-Cache', status).json(value);
};

// GET /api/contractors/:contractorId/jobs  (same parameters, plus status=open|closed|all)
// Anyone sees the contractor's open jobs. Only that contractor can ask for closed jobs or all of them.
// Not cached: the result depends on who is asking, and a shared key would leak closed jobs.
// A bad id throws a CastError, which the error middleware turns into a 400.
export const listByContractor = async (req, res) => {
  const { contractorId } = req.params;
  if (!(await Contractor.exists({ _id: contractorId }))) return res.status(404).json({ error: 'Contractor not found' });

  const isOwner = req.user?.role === 'contractor' && String(req.user.profile) === contractorId;
  return res.json(await runSearch(req.parsedQuery, { isOwner, extraFilter: { postedBy: contractorId } }));
};
