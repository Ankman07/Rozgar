# 016. Text index for keyword search
Status: accepted
Date: 2026-11-12

## Context
People search jobs by words ("plumber", "welding"). A case-insensitive, unanchored regular expression on `title` or `description` cannot use a normal index, so it reads every document, and a pattern built from user input can also be slow or malicious.

## Decision
A MongoDB text index over `title`, `description` and `skills`, weighted 10, 1 and 5 (title ranks above skills above description), `default_language: 'english'`. Searches use `$text`, so the user's words go to the index and never into a regular expression.

## Alternatives considered
- **Regex on the fields:** measured as the "what not to do" case. A regex that matched nothing examined all 90,068 open jobs and took 621 ms; a count with a regex took 341 ms against 3 ms for an exact location count.
- **`default_language: 'none'`:** tested against `english` on 5,000 sampled jobs (docs/metrics.md). `english` stems word forms: "plumbers" found the same 125 jobs as "plumber", and "weld" found the 550 "welding" jobs; `none` returned 0 for both. Hindi words in Latin letters ("mistri", "mazdoor", "kaam") matched identically in both, apart from an invented plural. `english` was chosen on that evidence.
- **An external search engine:** much more capable (prefixes, typos), but a new service to run.

## Consequences
- A text index is an inverted index: it maps each word to the jobs that contain it. A search for "plumb" does not find "plumber": "plumb" stems to the same word as "plumbing" (it returned 248, the same as "plumbing") and "plumber" stems differently, so no prefix or typo matching.
- Several words are OR (observed: "arc welder" found 7,198 jobs, more than either word alone, 5,101 and 2,220). Quotes make a phrase and a leading minus excludes a word.
- A collection can have only one text index, so adding a language or a field later means rebuilding it.
- Results are ranked by `textScore`, which needs an in-memory `SORT` stage: "plumber" examined 4,826 documents in 17 ms. That grows with the number of matches.
- It is the largest index (21.47 MB of 36.5 MB total) and the slowest to build (5.8 s on 100,000 jobs).
