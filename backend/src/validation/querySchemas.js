import { z } from 'zod';
import { optional } from './fields.js';
import { DISTRICT_MESSAGE, isDistrictCode } from '../utils/districts.js';
import { MAX_SKILL_LENGTH } from '../utils/jobFields.js';
import { MAX_FILTER_SKILLS, MAX_QUERY_LENGTH, SORTS } from '../utils/jobQuery.js';
import { DEFAULT_LIMIT, MAX_LIMIT, MAX_PAGE } from '../utils/paginate.js';

// Query-string schemas for the job lists. Query values arrive as text, so numbers are coerced, and an empty
// value (?minPay=) counts as not provided instead of becoming 0. Bad input is a 400 with field details.

const money = (label) =>
  optional(z.coerce.number({ error: `${label} must be a number` }).min(0, `${label} cannot be negative`).max(10_000_000, `${label} is too large`));

// A number with a default, where an empty value also takes the default.
const intWithDefault = (label, { min, max, fallback }) =>
  z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.coerce
      .number({ error: `${label} must be a number` })
      .int(`${label} must be a whole number`)
      .min(min, `${label} must be at least ${min}`)
      .max(max, `${label} can be at most ${max.toLocaleString('en-US')}`)
      .default(fallback)
  );

// ?skill=welding or ?skill=welding&skill=masonry. Either way it becomes a list.
const skillFilter = optional(
  z
    .union([z.string(), z.array(z.string())], { error: 'skill must be text' })
    .transform((value) => [].concat(value).map((skill) => skill.trim()).filter(Boolean))
    .pipe(
      z
        .array(z.string().max(MAX_SKILL_LENGTH, `A skill can be at most ${MAX_SKILL_LENGTH} characters`))
        .max(MAX_FILTER_SKILLS, `Filter by at most ${MAX_FILTER_SKILLS} skills`)
    )
);

const searchFields = z.object({
  q: optional(z.string().trim().max(MAX_QUERY_LENGTH, `q can be at most ${MAX_QUERY_LENGTH} characters`)),
  // ?district=490 is one district; adding &nearby=true includes its neighbours.
  district: optional(z.coerce.number({ error: DISTRICT_MESSAGE }).refine(isDistrictCode, DISTRICT_MESSAGE)),
  nearby: optional(z.enum(['true', 'false'], { error: 'nearby must be "true" or "false"' }).transform((value) => value === 'true')),
  // The old free-text place. Kept so shared links still work; the "contract" release removes it.
  location: optional(z.string().trim().max(100, 'location can be at most 100 characters')),
  skill: skillFilter,
  minPay: money('minPay'),
  maxPay: money('maxPay'),
  period: optional(z.enum(['day', 'month'], { error: 'period must be "day" or "month"' })),
  sort: optional(z.enum(SORTS, { error: `sort must be one of: ${SORTS.join(', ')}` })),
  page: intWithDefault('page', { min: 1, max: MAX_PAGE, fallback: 1 }),
  limit: intWithDefault('limit', { min: 1, max: MAX_LIMIT, fallback: DEFAULT_LIMIT }),
});

// Rules that involve more than one parameter.
const withCrossChecks = (schema) =>
  schema.superRefine((params, ctx) => {
    const problem = (path, message) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (params.sort === 'relevance' && !params.q) problem('sort', 'sort=relevance needs a keyword (q)');
    if (params.sort === 'payHigh' && !params.period) problem('sort', 'sort=payHigh needs a period');
    if (params.nearby && params.district === undefined) problem('nearby', 'Choose a district first, then include the districts near it');
    for (const name of ['minPay', 'maxPay']) {
      if (params[name] !== undefined && !params.period) problem(name, `${name} needs a period, because day and month pay cannot be compared`);
    }
    if (params.minPay !== undefined && params.maxPay !== undefined && params.maxPay < params.minPay) {
      problem('maxPay', 'maxPay must be at least minPay');
    }
  });

export const jobSearchSchema = withCrossChecks(searchFields);

// A contractor's own list adds a status filter. It is only honoured for the contractor who owns the list.
export const ownerJobsSchema = withCrossChecks(
  searchFields.extend({ status: optional(z.enum(['open', 'closed', 'all'], { error: 'status must be "open", "closed" or "all"' })) })
);
