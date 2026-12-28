import mongoose from 'mongoose';
import User from './User.js';
import { DISTRICT_MESSAGE, isDistrictCode } from '../utils/districts.js';

const laborerSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true },
    age: { type: Number, min: [18, 'Age must be at least 18'], max: 100 },
    gender: { type: String, enum: ['male', 'female', 'other'] },
    contact: { type: String, trim: true },
    // Only the last 4 digits are ever stored: the safest data is data we do not keep.
    aadhaarLast4: { type: String, trim: true, match: [/^\d{4}$/, 'aadhaarLast4 must be exactly 4 digits'] },
    education: { type: String, enum: ['primary', 'secondary', 'higher', 'graduate', 'postgraduate'] },
    skills: { type: String, trim: true }, // comma-separated, e.g. "plumbing, masonry"
    // Where the laborer is, as an official district code (490 is Pune). Never a GPS position, pincode or address.
    // The rule that one of these two is present lives in the registration schema (validation/schemas.js).
    districtCode: { type: Number, validate: { validator: isDistrictCode, message: DISTRICT_MESSAGE } },
    currentLocation: { type: String, trim: true }, // optional area or landmark, for display only
    language: { type: String, trim: true },
  },
  { timestamps: true } // adds createdAt / updatedAt
);

// Cascade: deleting a profile also deletes the login that points at it, so no account is left without a profile.
// Same limits as the other cascades: only for findOneAndDelete, and not transactional.
laborerSchema.post('findOneAndDelete', async (laborer) => {
  if (laborer) await User.deleteOne({ profile: laborer._id });
});

export default mongoose.model('Laborer', laborerSchema);
