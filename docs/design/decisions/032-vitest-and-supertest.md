# 032. Vitest and Supertest for all tests
Status: accepted
Date: 2026-11-16

## Context
Until now the backend had 246 unit tests on Node's built-in runner and a lot of manual curl checks. The curl checks proved things once. We need one runner for backend and frontend, that works with this project's native ES modules, and a way to call the Express app over HTTP in a test.

## Decision
- **Vitest** (3.2) for the backend and the frontend, with Testing Library and jsdom for React components.
- **Supertest** to send HTTP requests to the app in-process.
- The 246 existing `node:test` tests were ported in one commit: only the import lines changed, assertions stay `node:assert/strict`, and the list of test names before and after is identical (checked as a list, 246 and 246). New tests use Vitest's `expect`.

Why Vitest and not Jest (the choice was made before the phase; I checked the reason instead of trusting it): both packages are native ES modules. I read the current Jest documentation (version 30.5, 2026-11-16): ES module support is still described as experimental, and needs `--experimental-vm-modules` and extra configuration. Vitest runs ES modules directly, reuses the Vite configuration on the frontend, and has a Jest-compatible API (`describe`, `it`, `expect`, `vi`), so what is learned transfers.

## Alternatives considered
- **Jest:** more widely listed in job posts and the most documented. Not chosen because of the ES module setup above. The cost of this choice is that tutorials and Stack Overflow answers are more often written for Jest. The skills transfer directly, and what would change the answer is Jest's ESM support leaving experimental status, or a team that already standardized on Jest.
- **Keep `node:test`:** zero dependencies, but no component testing, and no coverage or mocking story shared with the frontend.
- **Vitest 5:** the newest version needs Vite 6 or newer, and the frontend is on Vite 5. Upgrading the build tool was outside this phase, so both packages use Vitest 3.2, which supports Vite 5. (A second reason to keep both on the same version: one set of behavior to learn.)
- **Rewrite the old assertions with `expect`:** hundreds of changes for no new coverage, and the risk of quietly weakening a test while converting it.

## Consequences
- `npm test` is `vitest run` in both folders.
- Two assertion styles exist in the backend for now (`node:assert` in the old files, `expect` in the new). Converting is possible later, file by file.
- Under Vitest's fake timers, Testing Library needs a small shim (a global `jest` with one method) to notice them; it is in `frontend/src/test/setup.js` with a comment.
- `@testing-library/react` pulls in `@testing-library/dom` as a peer dependency automatically. It is not listed in the allowed set but npm installed it because the package requires it.
