# 002. Generic CRUD factory
Status: accepted
Date: 2026-11-06

## Context
Laborers, contractors and jobs all needed the same five REST operations. Writing them three times would repeat about 40 lines per resource. The project's stated goal was to learn CRUD and REST. This record was **written after the fact** from the existing code.

## Decision
`crudController(Model)` (`backend/src/controllers/crud.js`) returns the five handlers for any Mongoose model, and `crudRouter(Model)` (`backend/src/routes/crudRouter.js`) maps the HTTP verbs and URLs to them. `app.js` mounts one router per model.

## Alternatives considered
- **Separate controller and router per resource:** the usual approach and easier to customise, but it repeats the same code three times and hides that the pattern is identical.
- **A generator or framework (for example a REST scaffold library):** less code, but it hides the mechanism, which defeats the learning goal and adds a dependency.

## Consequences
- Adding a resource is one model file and one `app.use` line.
- Every resource behaves identically, so a change to the pattern applies everywhere at once.
- Every route is open and passes `req.body` straight to Mongoose, so it exposes mass assignment: any schema field can be written by any client (see architecture section 7). Phase 3 needs a per-resource allowlist of writable fields.
- Resources whose rules differ (applications in Phase 2) will need custom handlers instead of the factory, so the factory is a starting point, not a rule.
