# 052. A place is an official district code, not free text
Status: accepted
Date: 2026-12-27

## Context
Jobs and profiles stored a typed place. "Pune", "pune city" and "Poona" are three different places to an exact match, so a search missed jobs that were right there, and "near me" could not be answered at all: text has no neighbours.

## Decision
Store `districtCode`, the district's number in the government's Local Government Directory (LGD; Pune is 490), chosen from a State list and then a District list. The typed place stays as an optional "area or landmark" that is only shown, never searched. The list is a file in the repository, built by `scripts/geo/build_districts.py`.

The stored value is the code, never the name. Names change (Ahmednagar is now Ahilyanagar), repeat across states, and will one day be translated. A code stays the same through all three, so correcting a name needs no change to stored data.

## Alternatives considered
- **Keep free text and clean it up** (synonyms, fuzzy matching): never finished, and still no answer to "what is near Pune".
- **Pincode:** more precise than anyone needs to choose a job, and people often do not know the pincode of a work site. It would also need a second, much larger dataset.
- **GPS:** the exact position of a worker is sensitive personal data, and storing it creates a duty to protect it. The question "is this job within reach?" does not need it. The site's `Permissions-Policy` already turns geolocation off, and that stays.
- **Store the name of the district:** readable in the database, but breaks on every rename.
- **A `districts` collection in MongoDB:** a query for data that never changes while the app runs, and one more thing to seed. A 65 KB file is read once at start-up.

## Consequences
- A search by place is an equality on a number, which an index serves directly.
- A district can be large. Two places in one district can be hours apart, and the "area" text is the only hint of that.
- The data is a snapshot and somebody has to rebuild it when districts change:
  - Source: LGD boundaries republished by `github.com/yashveeeeeeer/india-geodata`, declared CC0 there. I relied on that declaration and did not check it with the ministry.
  - It dates from about 2023. **Districts created since then may be missing.**
  - The script merges the nine Rajasthan districts abolished in December 2024 into the district each mainly came from (approximate at the edges), and drops two records that have no LGD code.
  - The downloaded file is not committed; its SHA-256 is in `backend/src/data/districts.json`.
- The backend and the frontend each have their own copy, because they are deployed separately. A test fails if the two differ.
- Jobs from before this change have no district and are not returned by a district search. See [054](054-expand-then-contract-for-shared-fields.md).
