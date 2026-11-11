import { z } from 'zod';
import {
  aadhaarSchema,
  emailSchema,
  hasAtLeastOneField,
  optional,
  panSchema,
  passwordSchema,
  requiredText,
  text,
  toAadhaarLast4,
} from './fields.js';

// One schema per request body. Fields that are not listed are dropped, so a handler only ever sees
// what it expects. Each schema runs before the handler (see middleware/validate.js).

const laborerFields = z.object({
  name: requiredText('Name', 100),
  age: optional(z.coerce.number().int('Age must be a whole number').min(14, 'Age must be at least 14').max(100, 'Age must be at most 100')),
  gender: optional(z.enum(['male', 'female', 'other'], { error: 'Gender must be male, female or other' })),
  contact: optional(text(20)),
  aadhaar: optional(aadhaarSchema),
  education: optional(z.enum(['primary', 'secondary', 'higher', 'graduate', 'postgraduate'], { error: 'Choose a valid education level' })),
  skills: optional(text(300)),
  currentLocation: requiredText('Current location', 100),
  language: optional(text(50)),
});

const contractorFields = z.object({
  companyName: requiredText('Company name', 100),
  businessType: requiredText('Business type', 100),
  contactDetails: requiredText('Contact details', 200),
  pan: optional(panSchema),
  jobPosting: optional(text(300)),
  operationalLocation: optional(text(100)),
});

const jobFields = z.object({
  title: requiredText('Title', 120),
  description: requiredText('Description', 2000),
  skills: optional(text(300)),
  payScale: optional(text(100)),
  location: optional(text(100)),
});

const credentials = { email: emailSchema, password: passwordSchema };

// `role: 'admin'` is not in the list on purpose: admins are not created through the API.
export const registerSchema = z.discriminatedUnion(
  'role',
  [
    z.object({ ...credentials, role: z.literal('laborer'), profile: laborerFields.transform(toAadhaarLast4) }),
    z.object({ ...credentials, role: z.literal('contractor'), profile: contractorFields }),
  ],
  { error: 'Role must be "laborer" or "contractor"' }
);

// Login does not apply the password rules: it only needs something to compare against.
export const loginSchema = z.object({
  email: z.string({ error: 'Email is required' }).trim().toLowerCase().min(1, 'Email is required').max(254),
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(200),
});

export const jobCreateSchema = jobFields;
export const jobUpdateSchema = jobFields
  .partial()
  .extend({ status: z.enum(['open', 'closed'], { error: 'Status must be "open" or "closed"' }).optional() })
  .refine(hasAtLeastOneField, 'Send at least one field to update');

// The applicant is taken from the login token, so the body carries only the optional message.
export const applicationCreateSchema = z.object({ message: optional(text(500)) });
export const applicationStatusSchema = z.object({
  status: z.enum(['accepted', 'rejected'], { error: 'Status must be "accepted" or "rejected"' }),
});

export const laborerUpdateSchema = laborerFields.partial().transform(toAadhaarLast4).refine(hasAtLeastOneField, 'Send at least one field to update');
export const contractorUpdateSchema = contractorFields.partial().refine(hasAtLeastOneField, 'Send at least one field to update');
