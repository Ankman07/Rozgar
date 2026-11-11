import mongoose from 'mongoose';
import Application from './Application.js';

const jobSchema = new mongoose.Schema(
  {
    title: { type: String, required: [true, 'Title is required'], trim: true },
    description: { type: String, required: [true, 'Description is required'], trim: true },
    skills: { type: String, trim: true }, // comma-separated required skills
    payScale: { type: String, trim: true },
    location: { type: String, trim: true },
    status: { type: String, enum: ['open', 'closed'], default: 'open' },
    // A reference, not a copy: contractor details are shared by many jobs and change over time.
    // The index makes "all jobs of one contractor" a lookup instead of a collection scan.
    // Set by the server from the logged-in contractor, never from the request body (see routes/resources.js).
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Contractor', required: [true, 'postedBy is required'], index: true },
  },
  { timestamps: true }
);

// Cascade: deleting a job removes its applications so none are left pointing at nothing.
// This hook runs for findOneAndDelete (what findByIdAndDelete uses), not for deleteMany, and it is not
// a transaction: a crash between the two deletes can leave orphans.
jobSchema.post('findOneAndDelete', async (job) => {
  if (job) await Application.deleteMany({ job: job._id });
});

export default mongoose.model('Job', jobSchema);
