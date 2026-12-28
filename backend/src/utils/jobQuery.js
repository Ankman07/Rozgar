import { isDistrictCode, nearbyCodes } from './districts.js';
import { normalizeLocation, normalizeSkill } from './jobFields.js';

export const SORTS = ['newest', 'relevance', 'payHigh'];
export const MAX_QUERY_LENGTH = 100;
export const MAX_FILTER_SKILLS = 5;

// The sort that will really be used. The default is relevance when there is a keyword and newest otherwise.
// `relevance` without a keyword and `payHigh` without a period cannot work, so they fall back to newest.
// `q` and `period` are the already-normalized values. The cache key uses this too, so `?sort=newest` and no
// sort at all share one cache entry when they mean the same thing.
export const resolveSortName = ({ q, period, sort }) => {
  let sortName = SORTS.includes(sort) ? sort : q ? 'relevance' : 'newest';
  if (sortName === 'relevance' && !q) sortName = 'newest';
  if (sortName === 'payHigh' && !period) sortName = 'newest';
  return sortName;
};

// The district part of a search, or null when no district was chosen. `nearby` means nothing without a district.
// The cache key uses this too: if the query and the key ever disagreed about which districts a search covers,
// people would be shown another district's jobs.
export const resolveDistrict = ({ district, nearby }) => (isDistrictCode(district) ? { district, nearby: nearby === true } : null);

// Builds the MongoDB filter, sort and projection for a job search. Pure: no database access, so every rule
// can be unit-tested. Nothing here builds a regular expression from user input: location and skills are
// compared with exact matches on normalized values, and keywords go to a text index.
//
// params (already validated by zod at the API, but handled defensively here too):
//   q        keyword search, matched by the text index
//   district an official district code: only that district
//   nearby   true: the district and its neighbours, from a list worked out in advance (utils/districts.js)
//   location the old free-text place: exact match on locationKey (normalized the same way as the stored value)
//   skill    one skill or a list; a list means "the job needs ALL of these"
//   minPay, maxPay, period   pay filter (see below)
//   sort     'newest' (default), 'relevance' (needs q), 'payHigh' (needs period)
//   status   only honoured for the owner: 'open' (default), 'closed' or 'all'
//
// Pay is compared as overlapping ranges. A job pays [pay.min, pay.max]; the searcher wants [minPay, maxPay].
// minPay keeps jobs whose pay.max is at least minPay ("can pay at least 600"), and maxPay keeps jobs whose
// pay.min is at most maxPay ("starts no higher than 800"). Day and month amounts cannot be compared, so the
// bounds only apply together with a period.
export const buildJobQuery = (params = {}, { isOwner = false } = {}) => {
  const filter = {};

  // The public sees open jobs only. The owner may also ask for closed ones, or all.
  if (isOwner && params.status === 'closed') filter.status = 'closed';
  else if (!(isOwner && params.status === 'all')) filter.status = 'open';

  const q = typeof params.q === 'string' ? params.q.trim().slice(0, MAX_QUERY_LENGTH) : '';
  if (q) filter.$text = { $search: q };

  const place = resolveDistrict(params);
  if (place) filter.districtCode = place.nearby ? { $in: nearbyCodes(place.district) } : place.district;

  const locationKey = typeof params.location === 'string' ? normalizeLocation(params.location) : '';
  if (locationKey) filter.locationKey = locationKey;

  const rawSkills = [].concat(params.skill ?? []).filter((skill) => typeof skill === 'string');
  const skills = [...new Set(rawSkills.map(normalizeSkill).filter(Boolean))].slice(0, MAX_FILTER_SKILLS);
  if (skills.length === 1) filter.skills = skills[0];
  else if (skills.length > 1) filter.skills = { $all: skills };

  const period = params.period === 'day' || params.period === 'month' ? params.period : undefined;
  const isBound = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  if (period) {
    filter['pay.period'] = period;
    if (isBound(params.minPay)) filter['pay.max'] = { $gte: params.minPay };
    if (isBound(params.maxPay)) filter['pay.min'] = { $lte: params.maxPay };
  }

  const sortName = resolveSortName({ q, period, sort: params.sort });

  // _id is always the last sort key. Many jobs can share a createdAt, and without a tiebreaker their order
  // is undefined, so items could repeat or vanish between pages.
  let sort;
  let projection = {};
  if (sortName === 'relevance') {
    sort = { score: { $meta: 'textScore' }, createdAt: -1, _id: -1 };
    projection = { score: { $meta: 'textScore' } }; // MongoDB needs the score in the projection to sort by it
  } else if (sortName === 'payHigh') {
    sort = { 'pay.max': -1, createdAt: -1, _id: -1 };
  } else {
    sort = { createdAt: -1, _id: -1 };
  }

  return { filter, sort, projection };
};
