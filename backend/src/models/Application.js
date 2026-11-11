import mongoose from 'mongoose';

// A laborer's application to one job. Its own collection (not an array inside Job) because the number
// of applicants per job is unbounded, it is queried from both sides, and its status changes on its own.
const applicationSchema = new mongoose.Schema(
  {
    // TODO(phase-3): take identity from the logged-in user instead of the request body
    laborer: { type: mongoose.Schema.Types.ObjectId, ref: 'Laborer', required: [true, 'laborer is required'] },
    job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: [true, 'job is required'] },
    status: { type: String, enum: ['pending', 'accepted', 'rejected'], default: 'pending' },
    message: { type: String, trim: true, maxlength: [500, 'Message must be at most 500 characters'] },
  },
  { timestamps: true }
);

// One application per laborer per job. The database enforces it, because a "check, then insert" in code
// lets two simultaneous requests both pass the check. The duplicate-key error becomes a 409.
// It also serves "all applications of one laborer", since laborer is the index's first key.
applicationSchema.index({ laborer: 1, job: 1 }, { unique: true });

export default mongoose.model('Application', applicationSchema);
