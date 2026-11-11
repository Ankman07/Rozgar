import mongoose from 'mongoose';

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
    // TODO(phase-3): take identity from the logged-in user instead of the request body
    postedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Contractor', required: [true, 'postedBy is required'], index: true },
  },
  { timestamps: true }
);

export default mongoose.model('Job', jobSchema);
