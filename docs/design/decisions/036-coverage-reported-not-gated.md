# 036. Coverage is reported, not gated
Status: accepted
Date: 2026-11-16

## Context
Coverage tools say which lines ran during the tests. A common practice is to fail the build below a percentage.

## Decision
The backend reports coverage (`npm run test:coverage`, V8 provider): text in the terminal, an HTML report, and a JSON summary that CI uploads as an artifact and shows in the job summary. The numbers are published in `docs/metrics.md`. **There is no threshold**, and nothing fails when the number is low.

## Alternatives considered
- **A minimum (for example 80%) that fails the build:** a gate pushes people to write tests that run lines without checking anything, to reach the number. A test with no assertions gives 100% and proves nothing.
- **A gate on the change (new code must be covered):** better aimed, but needs a service or a diff tool, which means a new dependency.
- **No coverage at all:** loses the one useful signal, which is where nothing runs.

## Consequences
- What coverage did and did not tell us here (from the report, see `docs/metrics.md`): `src/server.js` is at 0%, which is a true gap (no test starts the real server); `rateLimiters.js` is 75% without Redis and about 96% with it, a true statement about which tests need Redis; and `models/Contractor.js` is at 100% of lines yet deleting its cache hook failed only one test, which coverage could not show.
- The better check of whether the tests mean anything was the five deliberate breakages, not the percentage: 5 of 5 were caught.
- The coverage figure depends on how lines are counted: the same code gave 94.68% with LF line endings and 94.30% with CRLF.
- Only the backend has coverage. The frontend's coverage package is not one of the allowed frontend dev dependencies.
- If people start to ignore the number, or it falls without anyone noticing, a threshold is worth reconsidering, as a trend (a drop of a few points) and not as an absolute.
