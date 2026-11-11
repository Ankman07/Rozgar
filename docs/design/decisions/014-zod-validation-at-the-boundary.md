# 014. zod validation at the API boundary
Status: accepted
Date: 2026-11-11

## Context
Mongoose validates on save, but by then the data has reached the model, and its messages are tied to the schema. Handlers need to trust their input, and the rules should live in one place.

## Decision
One zod schema per request body in `backend/src/validation/`, run by `validate(schema)` before the handler. A bad body gets `400 { error, details: [{ field, message }] }`. A good body replaces `req.body` with the parsed result, so unknown fields are already dropped and values are trimmed and converted (for example `age` typed as text becomes a number, and `""` from an empty form field counts as not provided). The Mongoose schemas stay as a second layer. Alongside: `express.json({ limit: '10kb' })` (an 11 KB body got 413), `helmet`, and CORS limited to `CORS_ORIGIN`.

## Alternatives considered
- **Only Mongoose validation:** no field-level error list, and unknown or badly typed input reaches the model first.
- **Joi or a hand-written validator:** Joi is similar; hand-written checks drift apart across routes.
- **express-validator:** works per route with chained checks, and is less convenient for nested bodies like `profile`.

## Consequences
- Observed: a bad PAN produced `{ field: "profile.pan" }`, which the signup form shows beside the PAN input. A password over 72 bytes and `role: "admin"` were both refused with details.
- Rules such as the Aadhaar and PAN formats and the password length are unit-tested without a database.
- Every new route needs a schema, or its body is unchecked: this is a convention, not something enforced.
- Validation is the one place that knows the field list, so changing a field means changing the schema, the model and the writable allowlist.
