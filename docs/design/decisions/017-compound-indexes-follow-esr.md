# 017. Compound indexes follow ESR
Status: accepted
Date: 2026-11-12

## Context
Every filter query also sorts (newest first) and pages. A compound index serves all three only if its fields are in the right order: Equality fields first, then Sort fields, then Range fields (ESR). Each index costs memory and slows every write, so only measured ones belong.

## Decision
Five indexes on Job besides `_id` and the text index (see 016). Each ends in `_id` because the API sorts by `createdAt` and then `_id`:
`{status, locationKey, createdAt, _id}` (location filter), `{status, skills, createdAt, _id}` (skill filter, multikey), `{status, createdAt, _id}` (the unfiltered list), `{status, pay.period, pay.max, createdAt, _id}` (sort by pay), and `postedBy`.

## Alternatives considered
- **The planned indexes without `_id`:** measured with temporary indexes and `hint()`. `{status, locationKey, createdAt}` still needed an in-memory `SORT` (2,974 keys examined, 12 ms); adding `_id: -1` removed it (20 keys, 0 ms). Same for skills (14 ms to 0 ms).
- **A wrong order:** `{createdAt, status, locationKey}` examined all 100,000 keys and took 312 ms, slower than no index (about 64 ms). `{status, locationKey}` with no sort field needed an in-memory sort.
- **A pay-range index:** two designs examined 21,339 to 59,799 keys with an in-memory sort (69 to 221 ms). With the default-sort index present the planner instead walked the newest jobs and stopped after one page of matches (63 and 144 documents, 2 and 6 ms), so no pay-range index was added.

## Consequences
- Two indexes were not in the original plan and were added because `explain()` showed they were needed: the default-list index (95 ms before, under 1 ms after) and the pay-sort index. After the first four indexes, "sort by highest pay" got worse (110 ms to 538 ms); the fifth fixed it (0 ms). An index set can make a query worse, and only `explain` shows it.
- A rare pay filter walks further before it finds a page: 1,266 documents (17 ms) for 1700 to 1800 per day. An even rarer one was not tested.
- Index size is 36.5 MB against 47.4 MB of data. The write cost was not measured.
- Mongoose builds indexes at startup (`autoIndex`), which is convenient in development. Production usually turns it off (`MONGOOSE_AUTO_INDEX=false`) and builds indexes in a controlled step.
- Open question, measured but not explained: unhinted deep pages run slower than hinted ones (see 018).
