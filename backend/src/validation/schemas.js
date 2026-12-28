import { z } from 'zod';
import {
  aadhaarSchema,
  districtCodeSchema,
  emailSchema,
  hasAtLeastOneField,
  optional,
  panSchema,
  passwordSchema,
  requiredText,
  text,
  toAadhaarLast4,
} from './fields.js';
import { MAX_SKILL_LENGTH, MAX_SKILLS, normalizeSkills } from '../utils/jobFields.js';

// One schema per request body. Fields that are not listed are dropped, so a handler only ever sees
// what it expects. Each schema runs before the handler (see middleware/validate.js).
//
// districtCode is optional everywhere in this release, although today's forms always send it. The website and the
// API are deployed separately, so for a while an old form may talk to this API. A later release requires it
// (docs/design/decisions/054-expand-then-contract-for-shared-fields.md).

const laborerFields = z.object({
  name: requiredText('Name', 100),
  age: optional(z.coerce.number().int('Age must be a whole number').min(18, 'Age must be at least 18').max(100, 'Age must be at most 100')),
  gender: optional(z.enum(['male', 'female', 'other'], { error: 'Gender must be male, female or other' })),
  contact: optional(text(20)),
  aadhaar: optional(aadhaarSchema),
  education: optional(z.enum(['primary', 'secondary', 'higher', 'graduate', 'postgraduate'], { error: 'Choose a valid education level' })),
  skills: optional(text(300)),
  districtCode: optional(districtCodeSchema),
  currentLocation: optional(text(100)), // an area or landmark, for display
  language: optional(text(50)),
});

// A laborer needs a place: the district, or the free text that older forms send. This rule involves two fields, so
// it is a refinement, and it is added to the registration schema only. Putting it on laborerFields would break
// laborerUpdateSchema below: zod refuses to call .partial() on an object schema that has a refinement.
const laborerProfile = laborerFields.refine((profile) => profile.districtCode !== undefined || Boolean(profile.currentLocation), {
  error: 'Choose your district',
  path: ['districtCode'],
});

const contractorFields = z.object({
  companyName: requiredText('Company name', 100),
  businessType: requiredText('Business type', 100),
  contactDetails: requiredText('Contact details', 200),
  pan: optional(panSchema),
  jobPosting: optional(text(300)),
  districtCode: optional(districtCodeSchema),
  operationalLocation: optional(text(100)),
});

// A list of skills, normalized the same way as the stored values (trimmed, lowercase, no duplicates).
export const skillsSchema = z
  .array(
    z
      .string({ error: 'Each skill must be text' })
      .trim()
      .min(1, 'A skill cannot be empty')
      .max(MAX_SKILL_LENGTH, `A skill can be at most ${MAX_SKILL_LENGTH} characters`),
    { error: 'Skills must be a list' }
  )
  .max(MAX_SKILLS, `A job can list at most ${MAX_SKILLS} skills`)
  .transform(normalizeSkills);

// Pay as numbers. They must be real numbers, not text: "" must not quietly become 0.
export const paySchema = z
  .object({
    min: z.number({ error: 'Minimum pay must be a number' }).min(0, 'Pay cannot be negative').max(10_000_000, 'Pay is too large'),
    max: z.number({ error: 'Maximum pay must be a number' }).min(0, 'Pay cannot be negative').max(10_000_000, 'Pay is too large'),
    period: z.enum(['day', 'month'], { error: 'Pay period must be "day" or "month"' }),
  })
  .refine((pay) => pay.max >= pay.min, { error: 'Maximum pay must be at least the minimum', path: ['max'] });

const jobFields = z.object({
  title: requiredText('Title', 120),
  description: requiredText('Description', 2000),
  skills: optional(skillsSchema),
  pay: optional(paySchema),
  districtCode: optional(districtCodeSchema),
  location: optional(text(100)),
});

// The Turnstile token travels in the body so it has to survive validation (unknown fields are dropped). The type
// and the 2048-character limit are checked here; whether it is present is requireTurnstile's job, because a
// missing token must answer with the code "captcha_required" and not with a generic validation error.
const turnstileToken = z.string({ error: 'Verification token must be text' }).max(2048, 'Verification token is too long').optional();

const credentials = { email: emailSchema, password: passwordSchema, turnstileToken };

// `role: 'admin'` is not in the list on purpose: admins are not created through the API.
export const registerSchema = z.discriminatedUnion(
  'role',
  [
    z.object({ ...credentials, role: z.literal('laborer'), profile: laborerProfile.transform(toAadhaarLast4) }),
    z.object({ ...credentials, role: z.literal('contractor'), profile: contractorFields }),
  ],
  { error: 'Role must be "laborer" or "contractor"' }
);

// Login does not apply the password rules: it only needs something to compare against.
export const loginSchema = z.object({
  email: z.string({ error: 'Email is required' }).trim().toLowerCase().min(1, 'Email is required').max(254),
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(200),
  turnstileToken,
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
