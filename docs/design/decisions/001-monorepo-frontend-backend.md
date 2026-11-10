# 001. Monorepo with frontend and backend folders
Status: accepted
Date: 2026-11-06

## Context
The React app and the Express API are built together by one person and change together (a new field touches a model, a form and an API call). This record was **written after the fact** from the existing code, together with records 002 to 006 that are planned for later.

## Decision
One Git repository with `frontend/` (React + Vite) and `backend/` (Express + Mongoose), each with its own `package.json` and its own `npm install`. There is no root workspace tooling.

## Alternatives considered
- **Two repositories:** cleaner separation, but every cross-cutting change becomes two commits and two pull requests, and the history of one feature is split. Not worth it for one developer.
- **npm workspaces or a monorepo tool:** shared dependencies and one install command. It adds configuration to learn and nothing is shared between the two apps today.

## Consequences
- One clone, one history, and one README describe the whole system.
- Both apps can still be deployed separately: the frontend as static files, the API as a Node service.
- Two `npm install` steps and two terminals are needed to run locally.
- If code ever needs to be shared (for example validation rules), this layout will need a shared package or workspaces.
