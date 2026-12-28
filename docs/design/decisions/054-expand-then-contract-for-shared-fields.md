# 054. Expand, then contract, for a field two deployed apps share
Status: accepted
Date: 2026-12-27

## Context
The API (Render) and the frontend (Vercel) are deployed separately. There is always a time when one is new and the other is old, and a browser tab opened yesterday runs yesterday's frontend for as long as it stays open. Swapping `location` for `districtCode` in one step would break sign-up or posting for everyone caught in between. Old jobs and profiles also have no district, and nobody can work one out from free text reliably.

## Decision
Change a shared field in two releases.

1. **Expand (this release).** The API accepts and stores `districtCode` **and** still accepts the old fields. It requires neither on a job or a contractor. A new laborer needs one of the two. `?location=` still works. The new frontend asks for a district everywhere.
2. **Contract (a later release).** When nothing uses the old way any more, remove it:
   - require `districtCode` for a new laborer, contractor and job;
   - remove the `?location=` parameter, the "Location" filter label for old links in the frontend, `locationKey` and the hooks that fill it;
   - remove the index `jobs_status_location_created`. **Mongoose creates indexes but never drops them**, so it also has to be dropped by hand in the database.

**Deploy the API first, then the frontend.** The new frontend sends a laborer's district and may leave the area empty. The old API answers that with "Current location is required", so in the other order sign-up breaks until the API catches up. The same goes for a rollback: roll back the frontend first.

## Alternatives considered
- **Both at once:** the two platforms do not finish at the same moment, and open tabs stay old anyway.
- **An API version (`/api/v2`):** right when other people's clients depend on the API. Here it would mean two copies of the routes for one field.
- **Fill in the district of old records with a script:** guessing "Pune" is easy and "MIDC gate 2" is not. A wrong district is worse than none, because the job then shows up in the wrong search. Accounts ask their owner instead.

## Consequences
- For now two fields describe a place, with two indexes and a rule ("either one") that exists only for the change-over. That cost is why the second step must really happen.
- Before contracting, count what is left: open jobs without a `districtCode`, and requests that still use `?location=`. The second is not recorded today: the request log leaves out the query string on purpose.
- Old jobs are found by the plain list and by keyword, not by district. The frontend has no form for editing a job, so a contractor cannot add a district to an old one there (`PATCH /api/jobs/:id` accepts it). Such jobs leave when they are closed or posted again.
- The optional rule for laborers lives in the registration schema only, because zod cannot derive an "all fields optional" update schema from one that has a rule across fields.
