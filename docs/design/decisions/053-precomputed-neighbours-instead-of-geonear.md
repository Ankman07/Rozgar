# 053. "Nearby" is a list worked out in advance, not a distance query
Status: accepted, and measured on 2026-12-28 (see below)
Date: 2026-12-27

## Context
A worker in Pune wants to see jobs in Satara as well, but not in Nagpur. With places stored as district codes ([052](052-district-codes-instead-of-free-text.md)), something has to say which districts are near each other.

## Decision
`backend/src/data/districts.json` lists the neighbours of every district. Two districts are near each other when they share a border, or when their centres are at most 75 km apart. The border rule covers large districts, whose centres are far apart; the distance rule covers places like Mumbai, which a creek separates from its neighbours.

`GET /api/jobs?district=490&nearby=true` becomes `districtCode: { $in: [490, ...] }` on an ordinary compound index, `{status, districtCode, createdAt, _id}`. Results stay newest first.

Why that index fits: for a fixed `status` and one district, the index already holds the jobs newest first. For several districts MongoDB can read one such run per district and merge them, like merging sorted piles of cards, and stop after one page. The plan stage is called `SORT_MERGE`, and MongoDB chose it without being told to, for 6 districts and for 23.

## Alternatives considered
- **`$geoNear` on a `2dsphere` index:** the usual answer to "near me". It returns results by distance, so newest first means sorting every match in memory. It also needs a point per job, and the only point we have is the centre of the district, so it would compute the same distances again on every request to reach the same list.
- **`$geoWithin` with a circle:** filters without sorting by distance, so it is a stronger rival than `$geoNear`. It needs the same points, and cannot express "shares a border". The benchmark includes it.
- **`$lookup` against a collection of neighbours:** a join on each request for data that never changes.
- **Distance only, or border only:** each misses obvious cases. With the 75 km rule alone Pune would have no neighbours at all: the centre of its farthest neighbour is 173 km away.

## Consequences
- The number of districts in one search is small and known: 6 neighbours is typical (the median) and New Delhi has the most, 22. The Nicobars and Lakshadweep have none.
- No coordinates in the API and none in the database.
- "Near" is the same for everyone and cannot be tuned per search. A "within 30 km" slider would need real positions, and this decision would have to be made again.
- Changing the rule means rebuilding the file and deploying. Nothing stored changes.
- The cached job list needs the district and `nearby` in its key. Without them the second person to search got the first person's district; a test showed that before the fix.

## Measured
On 100,000 seeded jobs, for the district with the most neighbours (New Delhi, 23 codes), first page, newest first. All three ways found the same 9,645 jobs:

| way | documents read | sort in memory | median ms |
| --- | --- | --- | --- |
| list of districts (`$in`) | 20 | no | 1 |
| `$geoWithin` | 11,596 | yes | 57 |
| `$geoNear` | 11,499 | yes | 88 |

The measurement supports the decision. It also shows what the index is really for: page 1 of a busy area was already fast without it (3 ms), but counting the matches took 481 ms and now takes 12.5 ms, and a district with no jobs made MongoDB read all 90,068 open jobs. The index does not help a district search that also has a keyword or a skill. The computer was busy during the run, so trust the documents read more than the milliseconds. Details and limits: [docs/metrics.md](../../metrics.md).
