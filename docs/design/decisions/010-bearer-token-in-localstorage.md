# 010. Bearer token kept in localStorage
Status: accepted
Date: 2026-11-11

## Context
After login the browser has to prove who it is on every request. The API is stateless (no sessions in memory), so a signed token (JWT, HS256, 1 hour) carries the identity. The question is where the frontend keeps it. When deployed, the frontend and the API will be on different domains.

## Decision
The API returns the token in the JSON body. The frontend keeps it in `localStorage` (in one file, `frontend/src/auth/session.js`) and sends `Authorization: Bearer <token>`. On a 401 to a request that carried a token, the session is cleared and the user is sent to `/login`.

## Alternatives considered
- **httpOnly cookie:** scripts cannot read it, so a stolen token through XSS is much harder. But cookies are sent automatically, so CSRF protection is needed, and across domains the cookie needs `SameSite=None; Secure` and careful CORS with credentials.
- **Token in memory only:** safer against theft, but a page reload logs the user out.

## Consequences
- The weakness: any script that runs on the page (XSS) can read `localStorage` and steal the token. The defences are to avoid injecting untrusted HTML, to use short lifetimes, and to move to a cookie-based session later if the risk is not acceptable.
- No refresh tokens are implemented: when the token expires after 1 hour the user logs in again.
- Tokens cannot be revoked. Logging out only discards the token on that device, and a copied token works until it expires. (A deleted user is rejected at once, see 011.)
- If the JWT secret leaks, anyone can forge a token for any user, including an admin, until the secret is changed. Changing it logs everyone out. The server refuses to start with a secret shorter than 32 characters, and verification pins the algorithm to HS256: a test confirms that an unsigned token (`alg: none`) and one signed with another HS algorithm are rejected.
- Supersedes the identity part of 006, together with 012.
