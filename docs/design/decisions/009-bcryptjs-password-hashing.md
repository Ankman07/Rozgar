# 009. bcryptjs for password hashing
Status: accepted
Date: 2026-11-11

## Context
Passwords must be stored so that a stolen database does not reveal them. Encryption can be reversed with a key, so a stolen key exposes every password. A hash cannot be reversed, only guessed at, so the goal is to make each guess slow.

## Decision
Hash with `bcryptjs` at cost 12. bcrypt adds a random salt per password (identical passwords give different hashes) and its cost factor sets how slow one hash is. Passwords are limited to 8 to 72 bytes because bcrypt ignores everything past 72 bytes. For an unknown email, login still compares against a dummy hash so response time does not reveal which emails exist.

## Alternatives considered
- **Native `bcrypt`:** faster, but needs a native build step, which is a risk on Windows.
- **`argon2`:** the stronger modern choice, also native.
- **Node's built-in `crypto.scrypt`:** no dependency and a good algorithm. Not chosen because bcrypt is the more widely documented pattern for this exercise.

## Consequences
- Measured on this machine with bcryptjs (median of 5 hashes): cost 10 took 114 ms, cost 12 took 449 ms, cost 14 took 1819 ms. Each +2 costs about 4 times the time, so each +1 doubles it. That is the trade-off: a higher cost slows attackers and also every login.
- Login timing, 10 requests each: wrong password median 446 ms, unknown email median 438 ms, with overlapping ranges. At that sample size I saw no noticeable difference. I did not measure the unknown-email case without the dummy compare.
- If logins become slow under load: lower the cost a little, switch to native bcrypt (it runs off the main thread), and add rate limiting (Phase 5). Do not drop the cost far, because that weakens every stored hash.
- Existing hashes keep their old cost when the setting changes. Re-hashing at the next login would be needed to raise it.
