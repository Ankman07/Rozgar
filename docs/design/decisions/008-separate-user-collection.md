# 008. Separate User collection
Status: accepted
Date: 2026-11-11

## Context
Accounts need an email, a password hash and a role. The app already has Laborer and Contractor documents that describe a person or a company. There is also an admin who has no such profile.

## Decision
A `User` collection (`email`, `passwordHash`, `role`, `profileModel`, `profile`) holds credentials. `profile` points at the Laborer or Contractor document with `refPath`: `profileModel` says which collection, and it is set from the role at registration. An admin has no profile.

## Alternatives considered
- **Email and password on each profile model:** two copies of the login logic, and unique emails would have to hold across two collections. An admin would need a third place.
- **Store only `role` and `profile` id, and pick the model from the role in code:** simpler, but then `populate('profile')` cannot work without branching. `refPath` costs one extra field.

## Consequences
- Login, tokens and the email-uniqueness rule exist once, for every role. The unique index on `User.email` is the final guard against two simultaneous registrations.
- Registration writes two documents and MongoDB here has no transactions, so the profile is created first and deleted again if creating the user fails. A crash between the two steps can leave a profile that no user points at. Checked once: two simultaneous registrations with the same email gave one 201 and one 409, and exactly one profile and one user remained.
- Deleting a laborer or contractor also deletes their user (a delete hook), so no login is left without a profile.
- Deleting a user directly would leave an orphan profile. There is no route for that.
