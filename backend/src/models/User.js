import mongoose from 'mongoose';

// Login credentials live here, apart from the Laborer and Contractor profiles, so that login works the same
// for every role and an admin needs no profile.
const userSchema = new mongoose.Schema(
  {
    // The unique index is the final guard against two registrations with the same email at once.
    email: { type: String, required: [true, 'Email is required'], lowercase: true, trim: true, unique: true },
    // select: false keeps the hash out of every query unless it is asked for with .select('+passwordHash').
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['laborer', 'contractor', 'admin'], required: true },
    // refPath lets one field point at either collection: profileModel names which one.
    // It is set from the role at registration, so populate('profile') works without branching.
    profileModel: { type: String, enum: ['Laborer', 'Contractor'] },
    profile: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'profileModel',
      required: function profileRequired() {
        return this.role !== 'admin';
      },
    },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);
