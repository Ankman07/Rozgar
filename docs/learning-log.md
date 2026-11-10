# Learning log

One entry per finished phase, newest last. Entries are written from the commits and diffs, including the mistakes.

## Phase 1: Clean up and README

Commits: `ad66cf6`, `6c226ad`, `6fe9940`, `2b00917`, `e077af1`, `e4b97fb`.

**What I built**
- Deleted the old Django and Supabase mini-project (`miniproject/`, 86 tracked files) and renamed `Django.js` to `config.js`.
- Fixed the environment config: `frontend/.env.example` no longer points at port 8000, and the root `.gitignore` now fits the Node stack.
- Removed dead scaffolding (`store/`, `reference-html/`, empty asset folders, `productsData.js`, the About page) and turned Home into a small landing page.
- Replaced the `alert()` calls in signup with an inline success or error message.
- Wrote the root README (stack, architecture diagram, run steps, API table, roadmap) and tidied the frontend README.

**Why it was needed**
The repo carried a second, unused backend with hardcoded secrets in its history, and the docs described the wrong project. Anyone opening it could not tell which part was real. It is also meant to be shown to employers, so it had to look deliberate and be easy to run.

**How it works**
Nothing new runs. The work is structural: each deletion was preceded by a search for imports, so a file was removed only when nothing referenced it. `alert()` became a `status` state value (`{ type, message }`) rendered as a `<p>` above the form buttons. Success resets the form and error shows the server's message, as before.

**Alternatives I considered**
- Keeping the Django project in an `archive/` folder: rejected because it still carries the credentials and adds noise.
- A toast library for signup messages: rejected, since inline state needs no dependency.

**Mistakes and what they taught**
- A `sed` command meant to remove the About route deleted the whole import line in `Routers.js`, because that line also imported the other pages. `npm run build` still passed. The only clue was the build output: 35 modules transformed instead of the 71 seen after the fix. My explanation, which I did not test, is that the bundler treats the now-undeclared names as globals, so the error would only have appeared in the browser as a `ReferenceError`. Lesson: a passing build does not prove the imports are intact, so read the diff. This is why the editing rules in `AGENTS.md` exist.
- The coding agent told the owner the commits had not been pushed. The history scan later showed `origin/main` already held them. Lesson: check with `git log origin/main` instead of assuming.
- Deleting `miniproject/` also removed its untracked local `.env`. It was git-ignored and held old secrets, so the loss was harmless, but it was not something Git could restore.

**Interview question:** Your build is green but the app crashes on load. What could cause that?
**Answer:** A bundler only checks that the code parses and that imported files exist. A deleted import leaves an undeclared name that is not caught until it is run, so you need tests or a manual run on top of the build, and you read the diff.

## Guardrails

Commits: `8266631`, `df6bb29`, `08b44e7`, `070c8fc`.

**What I built**
- `AGENTS.md` and `CLAUDE.md` with identical rules for coding agents (safe editing, databases, secrets, git, reporting).
- `backend/src/utils/safety.js` with `assertSafeToRun` and `isMainModule`, plus 13 tests with Node's built-in test runner.
- `backend/src/scripts/README.md` with a template for future destructive scripts, and no runnable script.
- A `.githooks/pre-commit` hook that blocks env files, database URIs with an inline password and JWT-shaped tokens.
- A scan of the full git history for secrets.

**Why it was needed**
The `sed` slip in Phase 1 showed that rules written only in a chat prompt are forgotten. Putting them in files that agents read, and putting the secret check in a hook that runs on every commit, makes the safe path the default. Phase 4 will seed thousands of jobs, and the project will later use a hosted database, so a script must be unable to touch anything but a local development database by accident.

**How it works**
`assertSafeToRun` throws unless the `ALLOW_DESTRUCTIVE_SCRIPTS` flag equals `"true"`, the URI is plain `mongodb://`, the host parsed out of the URI is exactly `localhost`, `127.0.0.1` or `::1`, and the database name ends in `_dev` or `_test`. `isMainModule` compares `import.meta.url` with the file Node was started on, so importing a script does not run it. The hook reads the staged content with `git show :path` and uses `grep -q`, so it can name the file without printing the secret.

**Alternatives I considered**
- Checking the host with `uri.includes('localhost')`: rejected, because `mongodb://localhost.evil.com/...` would pass. Parsing the URI and comparing the host exactly avoids that, and a test covers it.
- A secret-scanning tool such as gitleaks: not used, because the task allowed no new dependencies. A plain shell hook covers the basic cases.
- Relying on `.gitignore` alone for `.env`: it does not stop a forced `git add -f`, which the hook test did.

**Mistakes and what they taught**
- The history scan showed a Django `SECRET_KEY`, a database password and a Supabase `anon` key committed in `fd8b297`, and `origin/main` already contained them. The project owner confirmed Supabase and Django are unused, so no rotation was needed. Lesson: scan before the first push, not after.
- The `isMainModule` test compares the file against `process.argv[1]` itself, so it can only pass. It checks the false case properly but is weak for the true case.
- The JWT check first looked too loose: a pattern for any long `eyJ...` string could match base64 hashes in `package-lock.json`. I tightened it to a full JWT shape (two `eyJ` segments and a signature). I reasoned about the false-positive risk but did not test it against the lock file.
- The hook also blocks documentation that contains placeholder URIs like `user:password@`. That is a deliberate trade-off.

**Interview question:** How do you make a destructive script safe to keep in a repo?
**Answer:** Make it refuse by default: require an explicit flag, parse and validate the connection string instead of substring matching, restrict it to local and clearly named databases, run it only when executed directly, and test the guard.

## Phase 2: Relations and the application flow

Not started.

## Phase 3: Authentication, roles and validation

Not started.

## Phase 4: Search, filter and pagination

Not started.

## Phase 5: Redis caching and rate limiting

Not started.

## Phase 6: Cloudflare Turnstile on signup and login

Not started.

## Phase 7: Automated tests and CI

Not started.

## Phase 8: Deploy and publish

Not started.
