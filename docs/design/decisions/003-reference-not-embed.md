# 003. Reference, not embed
Status: accepted
Date: 2026-11-11

## Context
Jobs need to know which contractor posted them, and applications need to know their laborer and job. The related data is shared (many jobs per contractor) and changes over time.

## Decision
Store ids, not copies: `Job.postedBy` references a Contractor, and `Application.laborer` and `Application.job` reference a Laborer and a Job. Reads that need the other side use `populate` with a short list of public fields.

## Alternatives considered
- **Embed the contractor inside each job:** one read gets everything, but contractor details are copied into every job and the copies drift apart when the contractor changes. It would also copy private fields like PAN into public job data.
- **Embed applications inside Job:** see 004 and the architecture document for why the array is unbounded and queried from two sides.

## Consequences
- Reads need `populate`. Observed with Mongoose debug logging: `GET /api/jobs` runs two queries, `jobs.find` and then one `contractors.find` with `_id: { $in: [...] }` and a projection of only the selected fields. It is one extra query per populated path, not one per job.
- Only public fields are populated (`companyName`, `operationalLocation` for contractors; `name`, `skills`, `currentLocation` for laborers), so PAN, contact details and Aadhaar are not returned there.
- Nothing in MongoDB enforces the reference: deleting a parent can leave children pointing at nothing. The cascades in 005 handle job and contractor deletes. Deleting a laborer does not yet delete their applications.
