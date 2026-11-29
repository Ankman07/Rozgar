# 047. Make navigation, previews and confirmed actions visibly different
Status: accepted for the frontend review branch
Date: 2026-11-29

## Context
The UI mixed live job actions with sample profile panels, and a failed list refresh could look like a failed publication. Internal links changed the URL without always moving the mobile viewport, screen-reader focus or browser title to the destination. A full reload worked, but threw away the benefit of a single-page application.

## Decision
Keep the existing role and API contracts. Use only allowlisted signed-in account fields for the profile; distinguish demonstration interactions in place. Track a job application per posting, separate a successful create from the refresh that follows, and label each state where the user acts. On route changes, manage the page title, scroll and focus without treating an edit to search parameters as a new page. A bounded in-memory history can restore the user's prior reading position.

## Alternatives and trade-offs
- A second POST could appear to recover a stale listing but risks a duplicate. Retry only the read after a confirmed creation. A browser-local guard does not supply server-level idempotency across refreshes, multiple devices or ambiguous network failures.
- Wiring every sample panel to a real write API would expand this design pass beyond its brief. Honest sample labels preserve the existing prototype without claiming an operation happened.
- A decorative camera zoom or new animation runtime would not solve clipping at 360px. The existing vector is reframed around known artwork coordinates; future artwork edits need a visual recheck. The uploaded film remains optional and currently supports an explicit retry after failure.
- The missing-page view is client-side recovery that depends on the host serving the SPA for deep links. It does not set a server-level HTTP 404.
