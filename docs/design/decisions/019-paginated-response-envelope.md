# 019. Paginated response envelope
Status: accepted
Date: 2026-11-12

## Context
`GET /api/jobs` returned a bare array. With pages, the client also needs to know the page, the size and how many jobs match in total.

## Decision
The job lists return `{ data, page, limit, total, totalPages }`. `total` comes from `countDocuments(filter)`. A page past the last returns 200 with `data: []` and the real `total`, not an error: the request itself is valid and the answer is "nothing here", which lets a client that held a stale page number recover by itself.

## Alternatives considered
- **Keep the array and put the numbers in headers** (`X-Total-Count`, `Link`): old clients keep working, but the numbers are easy to lose in proxies and awkward in browsers (CORS exposes few headers).
- **Return a `hasNext` flag instead of a total:** fetch `limit + 1` jobs and skip the count.

## Consequences
- This breaks any client that expects an array. The only client is the React app, which was updated in the same change (search, the contractor's job list and the applicants screen).
- `total` costs a second query on every request. Measured (median of 5, client side, 100,000 jobs): 40 ms for the unfiltered list (the page itself takes 0 ms), 3.1 ms for a location, 3.8 ms for a skill, 12.6 ms for a keyword, and 14.2 ms for a keyword plus location. The regex count measured as a "what not to do" took 341 ms.
- For this app a `hasNext` flag would only save something on the unfiltered list (about 40 ms at this size), and the UI shows "page x of y", which needs the total. The total was kept. The unfiltered count is a good candidate for caching in Phase 5.
- The screen that lists applicants per job (`Applicants`) now shows the newest 50 jobs only, and says so when there are more.
