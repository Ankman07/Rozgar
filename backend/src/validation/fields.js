import { z } from 'zod';
import { DISTRICT_MESSAGE, isDistrictCode } from '../utils/districts.js';

// Reusable field rules. They are exported on their own so they can be unit-tested without a database.

// Forms send "" for a field the user left empty. Treat that as "not provided", then apply the rule.
export const optional = (schema) => z.preprocess((value) => (value === '' || value === null ? undefined : value), schema.optional());

export const text = (max) => z.string().trim().max(max, `Must be at most ${max} characters`);
export const requiredText = (label, max) => z.string({ error: `${label} is required` }).trim().min(1, `${label} is required`).max(max, `Must be at most ${max} characters`);

export const emailSchema = z
  .string({ error: 'Email is required' })
  .trim()
  .toLowerCase()
  .max(254, 'Email is too long')
  .pipe(z.email('Enter a valid email address'));

// bcrypt only uses the first 72 BYTES of a password and ignores the rest, so the limit is in bytes (a
// non-ASCII character takes 2 to 4). Rejecting is safer than silently truncating.
export const passwordSchema = z
  .string({ error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .refine((password) => Buffer.byteLength(password) <= 72, 'Password must be at most 72 bytes');

// Aadhaar numbers are validated as 12 digits, but only the last 4 are ever stored (see toAadhaarLast4).
export const aadhaarSchema = z.string().trim().regex(/^\d{12}$/, 'Aadhaar must be a 12-digit number');

// PAN: five letters, four digits, one letter, for example ABCDE1234F.
// Uppercased before the check: a phone keyboard starts in lowercase, and the case carries no information.
export const panSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'PAN must look like ABCDE1234F');

// A district in a JSON body: a real number, not text, and one that is in the official list. The list holds only
// whole numbers, so a decimal is refused by the same check.
export const districtCodeSchema = z.number({ error: 'District must be a district code (a number)' }).refine(isDistrictCode, DISTRICT_MESSAGE);

// Replaces a validated `aadhaar` with `aadhaarLast4`, so the full number never leaves the validation layer.
export const toAadhaarLast4 = ({ aadhaar, ...rest }) => (aadhaar ? { ...rest, aadhaarLast4: aadhaar.slice(-4) } : rest);

export const hasAtLeastOneField = (value) => Object.keys(value).length > 0;
