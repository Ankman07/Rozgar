import mongoose from 'mongoose';
import Application from './Application.js';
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
    location: { type: String, trim: true }, // kept as typed, for display
    locationKey: { type: String }, // trimmed lowercase copy of `location`, set automatically, used for filtering
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
    // A reference, not a copy: contractor details are shared by many jobs and change over time.
    // The index makes "all jobs of one contractor" a lookup instead of a collection scan.
    // Set by the server from the logged-in contractor, never from the request body (see routes/resources.js).
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Contractor', required: [true, 'postedBy is required'], index: true },
  },
  { timestamps: true }
);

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

export default mongoose.model('Job', jobSchema);
