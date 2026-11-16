# 045. Demo data goes in through the app, and the demo says what it is
Status: accepted
Date: 2026-11-16

## Context
A recruiter needs something to look at, so the live database needs jobs and accounts. Strangers may also try the demo, and the sign-up form asks for an Aadhaar number and a PAN.

## Decision
- **No script inserts data into a hosted database.** The existing guards (`assertSafeToRun`, `assertLocalHost`) refuse any database that is not local, and no new script is added. The owner creates the demo data by hand through the site (Part B): one contractor, one laborer, 8 to 10 realistic jobs, an application and its acceptance, all fake.
- **A notice on the sign-up page and in the README:** "This is a portfolio demo. Do not enter real identity numbers or personal data." The README also says data may be deleted at any time and that the database has no backups, and that the demo accounts' passwords are not published.

## Alternatives considered
- **A seed script for production:** quick and repeatable, but it is exactly the kind of script that, aimed at the wrong database, destroys real data; the project's rules forbid it. It would also bypass the validation and the API's rules, so the data would not prove the app works.
- **Open registration with no notice:** strangers could enter real identity numbers into a hobby database with no backups and no security review.
- **Closed registration (invite only):** would stop strangers, but also recruiters trying the flow.
- **Publish demo credentials:** convenient, and invites anyone to log in and change the data. The README keeps a placeholder instead.

## Consequences
- Setting up the demo takes manual work, and it must be redone if the database is lost.
- The notice is a request, not a control: nothing stops someone typing a real number. The server still keeps only the last 4 Aadhaar digits ([013](013-store-only-last-4-aadhaar-digits.md)), but a PAN is stored in full, and the form's full Aadhaar number crosses the network before it is trimmed. That is why the notice is at the top of the form.
- The Turnstile check slows automated sign-ups, and the rate limits cap them, but neither makes the demo safe for real personal data.
- Handling personal data legally (India's rules on Aadhaar and PAN, privacy policies, deletion requests) has not been reviewed; the README says only what the demo is.
