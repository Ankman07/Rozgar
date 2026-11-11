# 013. Store only the last 4 Aadhaar digits
Status: accepted
Date: 2026-11-11

## Context
Laborers give an Aadhaar number and contractors a PAN. The safest data is data we do not keep: a database leak cannot expose a number that was never saved. I have not verified the current Indian rules on handling Aadhaar numbers, so minimization is the safe default, not a legal conclusion.

## Decision
- Aadhaar is validated as 12 digits at the API boundary, then reduced to `aadhaarLast4` before it reaches a model. The full number is never stored or returned.
- PAN is validated (`^[A-Z]{5}[0-9]{4}[A-Z]$`) and stored with `select: false`, so no query returns it unless `+pan` is asked for. Only its owner sees it, through `GET /api/auth/me`.

## Alternatives considered
- **Store the full number encrypted:** the key becomes the target, and key management is a larger problem than this project needs.
- **Store a hash of the number:** a 12-digit number has few possibilities, so a hash can be guessed by trying them all.
- **Do not collect it at all:** the cleanest, but the form asks for it today.

## Consequences
- Observed in the database after registering with a 12-digit number: the stored document had `aadhaarLast4` and no `aadhaar` field, and the full number did not appear anywhere in it.
- The full number cannot be recovered or used for later verification.
- PAN is still stored in full. Protecting it better (encryption, or not collecting it) is future work.
- The signup form says that only the last 4 digits are kept. The browser still sends the full number once over the request; it is dropped on the server.
