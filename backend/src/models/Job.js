import mongoose from 'mongoose';
import Application from './Application.js';
import { registerCacheInvalidation } from '../cache/invalidate.js';
import { DISTRICT_MESSAGE, isDistrictCode } from '../utils/districts.js';
import { MAX_SKILL_LENGTH, MAX_SKILLS, normalizeLocation, normalizeSkills } from '../utils/jobFields.js';

// Pay is numbers, not text, so jobs can be filtered and sorted by it ("at least 600 a day").
// `period` matters because 600 per day and 600 per month cannot be compared.
const paySchema = new mongoose.Schema(
  {
    min: { type: Number, required: [true, 'Minimum pay is required'], min: [0, 'Pay cannot be negative'] },
    max: {
      type: Number,
      required: [true, 'Maximum pay is required'],
      min: [0, 'Pay cannot be negative'],
      validate: {
        validator() {
          return this.max >= this.min;
        },
        message: 'Maximum pay must be at least the minimum',
      },
    },
    period: { type: String, required: [true, 'Pay period is required'], enum: { values: ['day', 'month'], message: 'Pay period must be "day" or "month"' } },
  },
  { _id: false }
);

const jobSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true },
    description: { type: String, required: [true, 'Description is required'], trim: true },
    // An array of lowercase words, not a comma-separated string: an index can hold one entry per element
    // (a multikey index), so "jobs that need welding" can be an index lookup instead of a scan of every text.
    skills: {
      type: [{ type: String, maxlength: [MAX_SKILL_LENGTH, `A skill can be at most ${MAX_SKILL_LENGTH} characters`] }],
      set: normalizeSkills,
      validate: {
        validator: (skills) => skills.length <= MAX_SKILLS,
        message: `A job can list at most ${MAX_SKILLS} skills`,
      },
    },
    pay: paySchema,
    // Where the job is, as an official district code (490 is Pune). This is what a place search matches.
    // Jobs from before it existed do not have one, and a district search does not return them.
    districtCode: { type: Number, validate: { validator: isDistrictCode, message: DISTRICT_MESSAGE } },
    location: { type: String, trim: true }, // optional area or landmark, kept as typed, for display
    locationKey: { type: String }, // trimmed lowercase copy of `location`, set automatically, for old ?location= links
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
    // A reference, not a copy: contractor details are shared by many jobs and change over time.
    // The index makes "all jobs of one contractor" a lookup instead of a collection scan.
    // Set by the server from the logged-in contractor, never from the request body (see routes/resources.js).
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Contractor', required: [true, 'postedBy is required'], index: true },
  },
  { timestamps: true }
);

// Indexes. Each one serves a query the API runs, and each costs memory and slows every write, so only
// indexes justified by explain() belong here (see docs/design/decisions/017-compound-indexes-follow-esr.md).
//
// Keyword search: GET /api/jobs?q=... A text index is an inverted index (word -> the jobs containing it).
// Weights make a title match rank above a skills match above a description match. A collection can have
// only one text index.
jobSchema.index(
  { title: 'text', description: 'text', skills: 'text' },
  { name: 'jobs_text', weights: { title: 10, skills: 5, description: 1 }, default_language: 'english' }
);
// The three indexes below follow ESR (Equality fields first, then Sort fields, then Range fields). Each ends in
// _id because the API sorts by createdAt and then _id (a tiebreaker for jobs that share a createdAt). Without
// _id in the index MongoDB cannot return rows already in that order, and falls back to an in-memory SORT:
// measured with explain() in docs/metrics.md.
//
// District filter, newest first: GET /api/jobs?district=490, and &nearby=true, which asks for a list of districts.
jobSchema.index({ status: 1, districtCode: 1, createdAt: -1, _id: -1 }, { name: 'jobs_status_district_created' });
// The old free-text filter, newest first: GET /api/jobs?location=... Remove it together with that parameter
// (docs/design/decisions/054-expand-then-contract-for-shared-fields.md).
jobSchema.index({ status: 1, locationKey: 1, createdAt: -1, _id: -1 }, { name: 'jobs_status_location_created' });
// Skill filter, newest first: GET /api/jobs?skill=... A multikey index, because `skills` is an array.
jobSchema.index({ status: 1, skills: 1, createdAt: -1, _id: -1 }, { name: 'jobs_status_skills_created' });
// The unfiltered list, newest first (the most-read query, and the deep pages of it). The planner also uses it for
// pay-range filters, by walking the newest jobs and stopping after one page of matches. Indexes built for the
// pay range itself were measured and were slower (docs/metrics.md), so there is none.
jobSchema.index({ status: 1, createdAt: -1, _id: -1 }, { name: 'jobs_status_created' });
// Sorting by highest pay: GET /api/jobs?sort=payHigh&period=... Equality fields (status, period), then the sort
// fields. Without it the sort happens in memory over every open job (measured: 524 ms against 1 ms).
jobSchema.index({ status: 1, 'pay.period': 1, 'pay.max': -1, createdAt: -1, _id: -1 }, { name: 'jobs_status_period_pay' });

// Keeps locationKey in step with location. On save it runs before validation.
jobSchema.pre('validate', function setLocationKey() {
  this.locationKey = this.location ? normalizeLocation(this.location) : undefined;
});

// Document hooks do not run for findByIdAndUpdate (what PATCH uses), so the same rule is applied here.
// Without it, changing a job's location would leave a stale locationKey and the job would be filtered wrongly.
jobSchema.pre('findOneAndUpdate', function syncLocationKey() {
  const update = this.getUpdate() ?? {};
  const location = update.location ?? update.$set?.location;
  if (location !== undefined) this.set('locationKey', location ? normalizeLocation(location) : undefined);
});

// Cascade: deleting a job removes its applications so none are left pointing at nothing.
// This hook runs for findOneAndDelete (what findByIdAndDelete uses), not for deleteMany, and it is not
// a transaction: a crash between the two deletes can leave orphans.
jobSchema.post('findOneAndDelete', async (job) => {
  if (job) await Application.deleteMany({ job: job._id });
});

// The public job list is cached (controllers/jobs.js), so any write to a job can make a cached list wrong:
// a new job, an edit, a job closing, a delete, the cascade from a contractor delete, a bulk insert. This moves
// the cache to a new version after each of them. Covered here, on the model, so no write path can forget it.
registerCacheInvalidation(jobSchema, { insertMany: true, bulkWrite: true });

export default mongoose.model('Job', jobSchema);
