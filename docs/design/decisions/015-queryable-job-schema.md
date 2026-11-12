# 015. Queryable job schema
Status: accepted
Date: 2026-11-12

## Context
Jobs had `skills` as one comma-separated string and `payScale` as free text. Neither can answer "jobs that need welding paying at least 600 a day" without scanning and parsing every job.

## Decision
- `skills` is an array of lowercase strings (trimmed, de-duplicated, at most 15, each at most 40 characters).
- `payScale` becomes `pay: { min, max, period }` with numbers (`period` is `day` or `month`, `max` at least `min`).
- `locationKey` is a trimmed lowercase copy of `location`, set automatically. `location` stays as typed, for display.
- The normalization lives in one place (`utils/jobFields.js`), used by the model, the zod schemas and the search filters, so a stored value and a searched value always look the same.

## Alternatives considered
- **Keep the comma string and search it with a regular expression:** cannot use an index and is built from user input (see 016).
- **Parse pay out of the text at query time:** unreliable, and cannot be indexed.
- **A separate Skill collection:** more flexible, but a join for every search and far more than this app needs.

## Consequences
- An index can hold one entry per array element (a multikey index), so a skill filter is a lookup. Measured on 100,000 jobs: the skill-only query went from a full scan of 100,000 documents (69 ms) to 20 documents examined (0 ms).
- `findByIdAndUpdate` (what PATCH uses) does not run document `pre('validate')` hooks, so a second hook on `findOneAndUpdate` keeps `locationKey` in step. Checked: after changing a job's location to "  Nagpur City ", `locationKey` became `nagpur city` and the job was found by that location.
- Day and month pay cannot be compared, so pay filters need a `period`.
- Old jobs (text `skills`, `payScale`) do not match the new schema and must be deleted through the app.
- A skill typed as "Arc Welding" is stored as `arc welding`; a skill filter matches the whole stored phrase, not a part of it.
