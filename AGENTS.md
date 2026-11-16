# Rules for coding agents working on Rozgar

## Editing code safely
- Do not use `sed`, `awk`, `perl -i`, or other stream editors to change source files. Use the editor or file-edit tool so the change is explicit.
- After any edit that touches imports, exports, routes or more than one file, run `git diff` on the changed files and read it before moving on. Check that no import or export line was lost.
- Before every commit, run `npm test` in both `backend` and `frontend`, and `cd frontend && npm run build`. Do not commit if any of them fails.
- Never weaken, skip or delete a test to make it pass, and never add retries. If a test fails, fix the code or fix the test for a reason you can state.
- A bug fix needs a test that failed before the fix and passes after it.
- Keep changes inside the scope of the task. No unrelated cleanups or formatting changes.
- If you notice you made a mistake, say so in your report, even if you already fixed it.

## Data and databases
- Never run a seed, reset, wipe or drop script against any database except a local development one. Never run one at all unless the user asked for it in this session.
- Every script that can delete, drop, seed or overwrite data must call `assertSafeToRun` from `backend/src/utils/safety.js` before it touches the database.
- Scripts must run only when executed directly, never when imported.
- Never use a connection string from `.env` that points to a hosted or remote database for any script.
- Data enters the database through the normal API and app flows, not through ad hoc insert commands, unless the user explicitly asks.
- Tests never connect to a database that is not the in-memory one the test setup starts. They ignore `MONGODB_URI` and `REDIS_URL`, and the Redis tests run only against a local Redis named by `TEST_REDIS_URL`.

## Redis
- Only ever connect to a local Redis (`localhost`, `127.0.0.1`, `::1`) from scripts and tests.
- Never run `FLUSHALL`, `FLUSHDB`, `KEYS *` or `DEBUG` commands. Invalidate by changing a version number, and use `SCAN` if you ever need to look at keys.
- Every key this project writes starts with `rozgar:`.
- Redis must never be required for the app to work. The API must start and serve requests with Redis absent.

## Secrets
- Never commit `.env` files, keys, passwords, tokens or connection strings. Only `.env.example` files with empty or fake values are allowed.
- Never print a secret in output, logs or commit messages. If you must refer to one, show only the first 4 characters.
- Never log or print a Turnstile token or a real Turnstile key. Use only Cloudflare's published test keys in code, tests and `.env.example`.
- If you find a secret in the code or in git history, stop and tell the user. Do not try to rewrite history yourself.

## Git
- Never commit or push unless the user asks. Never force-push, rewrite history, or delete branches without being asked.
- Ask before creating a branch.
- Show `git status` and the list of changed files before asking to commit.

## Reporting
- At the end of every task report: what changed, what you ran to check it (with the result), anything you skipped, and anything surprising.

## Teaching mode (this project is for learning)

The owner is learning MERN, REST design and system design through this project. Every task must explain itself.

- Explain the why before the how. For each meaningful change, say what problem it solves and why this approach was chosen over the realistic alternatives.
- Explain the how in plain terms: the mechanism (for example, what `populate` does to the query), not only the code.
- Name the trade-offs. Say what the choice costs and what would make you choose differently.
- Code comments explain why, not what. Do not narrate obvious lines.
- Design decisions that shape the system get a short decision record in `docs/design/decisions/` (see the template there). Do this in the same commit as the change.
- Every phase adds an entry to `docs/learning-log.md` and updates `docs/design/architecture.md` if the architecture changed.
- Never present a guess as a fact. If you did not measure or verify something, say so. Do not invent performance numbers.
- Final report format for every task: What changed / Why / How it works / Alternatives considered / Trade-offs and known gaps / One interview question this teaches, with a short answer.
