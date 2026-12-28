import { createHash } from 'node:crypto';
import { MAX_FILTER_SKILLS, MAX_QUERY_LENGTH, resolveDistrict, resolveSortName } from '../utils/jobQuery.js';
import { normalizeLocation, normalizeSkill } from '../utils/jobFields.js';
import { parsePagination } from '../utils/paginate.js';

// The cache key is built from the CANONICAL search, not from the URL. `?page=1&limit=20`, `?limit=20`, a
// reordered query string and one with an unknown parameter all describe the same search, so they must share
// one cache entry. If the key came from the raw URL, anyone could fill the cache with endless junk variants
// of one query (`?x=1`, `?x=2`, ...) and push the useful entries out.
//
// Canonical means: only the parameters the search understands, normalized exactly as the query builder
// normalizes them, defaults filled in, and the sort resolved to the one that will really be used.
//
// A parameter added to buildJobQuery MUST be added here as well. One that is missing raises no error: two
// different searches just share an entry, and the second person is shown the first person's jobs.
export const canonicalJobParams = (params = {}) => {
  // Keyword search ignores case and extra spaces, so they are folded here too.
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, MAX_QUERY_LENGTH).replace(/\s+/g, ' ').toLowerCase() : '';
  const location = typeof params.location === 'string' ? normalizeLocation(params.location) : '';

  // "Has all of these skills" does not depend on order, so the list is sorted.
  const rawSkills = [].concat(params.skill ?? []).filter((skill) => typeof skill === 'string');
  const skills = [...new Set(rawSkills.map(normalizeSkill).filter(Boolean))].slice(0, MAX_FILTER_SKILLS).sort();

  const period = params.period === 'day' || params.period === 'month' ? params.period : '';
  const isBound = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
  const { page, limit } = parsePagination(params);

  const canonical = { page, limit, sort: resolveSortName({ q, period, sort: params.sort }) };
  if (q) canonical.q = q;
  const place = resolveDistrict(params);
  if (place) {
    canonical.district = place.district;
    if (place.nearby) canonical.nearby = true;
  }
  if (location) canonical.location = location;
  if (skills.length > 0) canonical.skill = skills;
  if (period) {
    canonical.period = period;
    // Pay bounds only mean something together with a period (see buildJobQuery).
    if (isBound(params.minPay)) canonical.minPay = params.minPay;
    if (isBound(params.maxPay)) canonical.maxPay = params.maxPay;
  }
  return canonical;
};

// JSON with the keys sorted, so the same object always gives the same text.
export const stableStringify = (value) => {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
};

// rozgar:jobs:list:v<version>:<sha1 of the canonical search>
// The version comes first so a new version leaves every old key unreachable. The hash keeps the key short
// and free of user text. `prefix` is only ever changed by the Redis tests, so a test run writes under its own
// namespace and can clean up exactly its own keys; the default is the real prefix.
export const DEFAULT_KEY_PREFIX = 'rozgar:jobs';
export const jobsListKey = (params, version, prefix = DEFAULT_KEY_PREFIX) =>
  `${prefix}:list:v${version}:${createHash('sha1').update(stableStringify(canonicalJobParams(params))).digest('hex')}`;
