import mongoose from 'mongoose';
import Application from './Application.js';
import Job from './Job.js';

const contractorSchema = new mongoose.Schema(
  {
    companyName: { type: String, required: [true, 'Company name is required'], trim: true },
    businessType: { type: String, required: [true, 'Business type is required'], trim: true },
    contactDetails: { type: String, required: [true, 'Contact details are required'], trim: true },
    pan: { type: String, trim: true },
    jobPosting: { type: String, trim: true },
    operationalLocation: { type: String, trim: true },
  },
  { timestamps: true }
);

// Cascade: deleting a contractor removes their jobs and the applications to those jobs.
// Job.deleteMany does not fire the job's own cascade hook, so the applications are deleted here, first.
// Same limits as the job cascade: only for findOneAndDelete, and not transactional.
contractorSchema.post('findOneAndDelete', async (contractor) => {
  if (!contractor) return;
  const jobIds = await Job.find({ postedBy: contractor._id }).distinct('_id');
  await Application.deleteMany({ job: { $in: jobIds } });
  await Job.deleteMany({ postedBy: contractor._id });
});

export default mongoose.model('Contractor', contractorSchema);
