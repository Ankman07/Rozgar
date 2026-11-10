# Decision records

A short record is kept for each decision that shapes the system, so the reasoning survives after the code changes. Code shows what was built; a record shows why, and what was rejected.

Copy this template for a new record. Number records in order (`NNN-short-title.md`) and never delete one: when a decision changes, write a new record and mark the old one "superseded by NNN".

```
# NNN. Title
Status: accepted | superseded by NNN
Date: YYYY-MM-DD
## Context
What problem or constraint forced a decision.
## Decision
What we chose, in one or two sentences.
## Alternatives considered
Each realistic option and why it was not chosen.
## Consequences
What gets easier, what gets harder, what we must remember later.
```

## Index

| Record | Status |
| --- | --- |
| [001 Monorepo with frontend and backend folders](001-monorepo-frontend-backend.md) | accepted |
| [002 Generic CRUD factory](002-generic-crud-factory.md) | accepted |

Records 003 to 006 (reference not embed, unique index for duplicate applications, cascade deletes, temporary identity) are to be written when Phase 2 lands, because the code they describe does not exist yet.
