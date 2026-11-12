# 018. Offset pagination with an _id tiebreaker
Status: accepted
Date: 2026-11-12

## Context
The job list needs pages. The UI shows page numbers, and jobs are sorted newest first. In the seed, posting times are rounded to the hour, so many jobs share a `createdAt` (among the 2,974 Pune jobs, 664 timestamps are each shared by more than one job).

## Decision
`page` and `limit` (default 20, maximum 50) with `skip` and `limit`. Every sort ends in `_id` as the last key, so the order is fully defined.

## Alternatives considered
- **Cursor (keyset) pagination:** "jobs after this createdAt and _id". Cost stays flat on deep pages, but there are no page numbers and no jumping to a page. Not chosen because the UI uses page numbers.
- **No tiebreaker:** the order between jobs with the same `createdAt` is then not defined by the query, so items could repeat or disappear between pages.

## Consequences
- Skip makes MongoDB walk past the skipped index entries. Page 2000 of the default list examines 40,000 keys. Measured on 100,000 jobs, with the index, as the API runs it: page 1 0 ms, page 500 62 ms, page 2000 176 ms. Without an index the same pages took 95, 134 and 246 ms.
- The same query with `hint("jobs_status_created")` took 0, 6 and 24 ms, with the same index and the same keys examined. `allPlansExecution` showed the unhinted query trialling 4 candidate plans (3 rejected) every run, and actual timed queries showed the same gap. I did not find out why the plan was not reused. A hint in the API would remove most of the deep-page cost; it was not added.
- Checked by walking every page at `limit=50`: location=pune (2,974 jobs, 60 pages), skill=welding (3,840), q=plumber by relevance (2,162) and pay sort (59,898 jobs, 1,198 pages) each returned exactly `total` unique ids, no duplicates and no gaps.
- I could not reproduce the instability without the tiebreaker: walking the Pune jobs sorted by `createdAt` alone also gave no duplicates or gaps. So the tiebreaker is a guarantee that holds whatever the query plan does, not something I saw fail on this data.
- Switch to keyset pagination if users routinely go deep (past a few hundred pages), or if the data changes so often that pages shift between requests. Neither threshold was measured.
- Results can shift between page requests if jobs are added or closed in between.
