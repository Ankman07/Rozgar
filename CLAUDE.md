# Rules for coding agents working on Rozgar

## Editing code safely
- Do not use `sed`, `awk`, `perl -i`, or other stream editors to change source files. Use the editor or file-edit tool so the change is explicit.
- After any edit that touches imports, exports, routes or more than one file, run `git diff` on the changed files and read it before moving on. Check that no import or export line was lost.
- Before every commit, run the build and the tests that exist: `cd frontend && npm run build` and, once tests exist, `cd backend && npm test`. Do not commit if either fails.
- Keep changes inside the scope of the task. No unrelated cleanups or formatting changes.
- If you notice you made a mistake, say so in your report, even if you already fixed it.

## Data and databases
- Never run a seed, reset, wipe or drop script against any database except a local development one. Never run one at all unless the user asked for it in this session.
- Every script that can delete, drop, seed or overwrite data must call `assertSafeToRun` from `backend/src/utils/safety.js` before it touches the database.
- Scripts must run only when executed directly, never when imported.
- Never use a connection string from `.env` that points to a hosted or remote database for any script.
- Data enters the database through the normal API and app flows, not through ad hoc insert commands, unless the user explicitly asks.

## Secrets
- Never commit `.env` files, keys, passwords, tokens or connection strings. Only `.env.example` files with empty or fake values are allowed.
- Never print a secret in output, logs or commit messages. If you must refer to one, show only the first 4 characters.
- If you find a secret in the code or in git history, stop and tell the user. Do not try to rewrite history yourself.

## Git
- Never commit or push unless the user asks. Never force-push, rewrite history, or delete branches without being asked.
- Ask before creating a branch.
- Show `git status` and the list of changed files before asking to commit.

## Reporting
- At the end of every task report: what changed, what you ran to check it (with the result), anything you skipped, and anything surprising.
