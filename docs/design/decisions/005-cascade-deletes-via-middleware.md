# 005. Cascade deletes via Mongoose middleware
Status: accepted
Date: 2026-11-11

## Context
MongoDB has no foreign keys. Deleting a job or a contractor would leave applications and jobs pointing at records that no longer exist.

## Decision
`post('findOneAndDelete')` hooks in the models. Deleting a job deletes its applications (`Job.js`). Deleting a contractor deletes the applications of their jobs, then their jobs (`Contractor.js`). This works for the existing generic `DELETE /api/jobs/:id` and `DELETE /api/contractors/:id`, because `findByIdAndDelete` runs `findOneAndDelete`.

## Alternatives considered
- **Soft delete** (mark records as deleted): nothing is lost and it can be undone, but every query must filter deleted records, and personal data stays in the database.
- **Transaction:** all-or-nothing, but it needs a replica set, which the single local MongoDB does not have.
- **Refuse to delete while children exist:** safe, but the user must delete applications and jobs by hand first.

## Consequences
- Checked by hand: after deleting a job its application list was empty, and after deleting a contractor their jobs returned 404 and the laborer's application list was empty.
- Not transactional: if the server crashes between the steps, orphans can remain (an application whose job is gone). Not reproduced.
- The hook runs only for `findOneAndDelete`. Other delete methods (for example `deleteMany`) have their own hooks and do not trigger it. The contractor hook deletes applications itself for that reason. I did not test this Mongoose behavior.
- Deleting a laborer does not delete their applications yet (found from reading the code, not tested). The applications list then shows "Laborer no longer available".
