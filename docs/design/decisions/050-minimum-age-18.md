# 050. Workers must be 18 or older
Status: accepted
Date: 2026-12-07

## Context
Registration accepted an age of 14, on a board that lists trades such as welding, masonry and electrical work. A bug report raised that Indian law, as its author understood it, restricts under-14 employment and keeps adolescents (14 to 18) out of hazardous occupations. **Neither the author nor I have checked the law**, so this is a product choice, not a compliance claim.

## Decision
The minimum age is 18, enforced in the request validation and again in the Mongoose model, and shown on the signup form. Age stays optional, as before.

## Alternatives considered
- **Keep 14:** matches the youngest age the report says may work at all, but then the app would have to know which trades are hazardous and block those for adolescents.
- **16, or per-trade limits:** needs a list of hazardous trades that someone qualified maintains. Far more than a demo needs.
- **Make age required:** would close the "leave it empty" path, but collects more personal data and was not asked for.

## Consequences
- Someone under 18 can still leave age empty or type a false one. Nothing here verifies identity.
- A stored profile with an age under 18 stays as it is until its age is edited. I did not look at the live database.
- If the legal position is checked and allows supervised work from 16, this record is the place to change it.
