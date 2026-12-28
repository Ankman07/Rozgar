import mongoose from 'mongoose';
import Application from './Application.js';
import Job from './Job.js';
import User from './User.js';
import { registerCacheInvalidation } from '../cache/invalidate.js';
import { DISTRICT_MESSAGE, isDistrictCode } from '../utils/districts.js';

const contractorSchema = new mongoose.Schema(
  {
    companyName: { type: String, required: [true, 'Company name is required'], trim: true },
    businessType: { type: String, required: [true, 'Business type is required'], trim: true },
    contactDetails: { type: String, required: [true, 'Contact details are required'], trim: true },
    // select: false excludes PAN from every query unless it is asked for with .select('+pan').
    pan: { type: String, trim: true, select: false },
    jobPosting: { type: String, trim: true },
    districtCode: { type: Number, validate: { validator: isDistrictCode, message: DISTRICT_MESSAGE } }, // official district code
    operationalLocation: { type: String, trim: true }, // optional area or landmark, for display only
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
  await User.deleteOne({ profile: contractor._id }); // and the login that points at this profile
});

// A cached job list shows each job's contractor (company name and location, see controllers/jobs.js). So a
// change to a contractor, or the contractor being deleted, can make a cached list wrong. Creating a contractor
// cannot (a new contractor has no jobs yet), so a first save does not bump. The cascade above also deletes
// jobs, and the Job model's own hooks bump for those.
registerCacheInvalidation(contractorSchema, { ignoreNew: true });

export default mongoose.model('Contractor', contractorSchema);
