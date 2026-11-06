import mongoose from 'mongoose';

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

export default mongoose.model('Contractor', contractorSchema);
