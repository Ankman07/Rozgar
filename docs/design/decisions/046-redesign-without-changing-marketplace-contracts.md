# 046. Share a visual system, not a new marketplace implementation
Status: accepted (presentation and review approach; replacement logo artwork still requires owner review)
Date: 2026-11-29

## Context
Rozgar is a portfolio demo for laborers looking for work and contractors posting jobs. Its audience includes people using mid-range Android phones outdoors on mobile data. The redesign should bring the supplied two-tone R identity and motion language into the product without slowing down a job search, obscuring a form error or changing who can perform an action.

## Decision
Keep the router, role checks, auth/API contracts and existing form behaviour. Use one shared, mobile-first presentation system. Name colours in three layers: primitives in `frontend/src/styles/tokens.css`, semantic roles such as action and focus, and component aliases only where useful. Other CSS files consume the names rather than copying hex colours. `npm run check:design` checks authored source CSS without external dependencies; both the CI build and the production build call it.

Treat the hero as a progressive enhancement: the main links must work without the film, a pointer, or an animation finishing. Serve visual assets locally. Keep the English-first layout comfortable for Devanagari and longer labels. The supplied mark is the identity reference; presenting a cleaned raster does not imply Ankit has approved new vector artwork.

This brief asks for a single whole-site GitHub update. Review one integration change with separate route-level checks rather than presenting independent page branches as separately approved. A GitHub change is not, on its own, evidence of a production deployment.

## Alternatives considered
- **Build a parallel landing site.** It could look polished while its job cards or CTAs do not lead to the real search, registration or role dashboards.
- **Replace the form/search code alongside the layout.** That would increase the risk of losing keyboard submission, validation recovery, URL history or CAPTCHA expiry. Reuse those behaviours instead.
- **Add a UI kit, colour linter or an animation framework solely for this pass.** Extra code and downloaded assets would compete with the first useful action on a phone. The colour rule is narrow enough for a local script; it is not a replacement for accessibility testing.

## Consequences
Changing a theme no longer requires hunting for copied hex values in component styles. The check does not establish contrast, tap-target size, real-device performance or semantics. Inspect those independently, at 360, 768 and 1280 pixels, including keyboard focus, reduced motion and a second browser.

Use synthetic fixtures for six review journeys across all seven existing routes:

| Journey | What must still work |
| --- | --- |
| Discovery: `/` → `/jobs` | Discover the primary actions; open and share a filtered URL; paginate, go back, see empty/error states. |
| Login: `/login` | Keyboard labels and submission, single-use verification, error/cooldown feedback, restore session and land in the correct role. |
| Registration: `/signup` | Laborer three-step and contractor two-step paths; Previous, inline validation, demo identity warning and last-step verification. |
| Laborer: `/dashboard` | Browse, apply, explain a duplicate and read application status. |
| Contractor: `/dashboard` | Create a listing, close and reopen it, confirm deletion, review applicants and accept or reject. |
| Role boundaries and notices: `/admin`, `/notifications` | Refuse anonymous/incorrect roles, navigate the admin panels and distinguish simulated notifications from real messages. |

Keep the old API-facing tests and the backend suite intact. To undo the visual release, revert the integrated Git change; hosting promotion or rollback is a separate state to verify.
