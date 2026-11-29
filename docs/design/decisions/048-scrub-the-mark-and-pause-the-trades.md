# 048. Separate timed trade illustrations from a scroll-driven mark
Status: accepted for frontend review
Date: 2026-11-29

## Decision
Use four authored viewport-matched stills for the carousel. Reserve its size first, request the initial SVG immediately and warm the next only when the gallery is visible and rotating. Changing an active picture waits for that image to load. Keyboard visitors can stop rotating before they read or interact, and direct previous/next is available on every input device.

Make the original logo assemble as its section comes into view. The animation is a bounded function of viewport position, so natural forward/reverse scrolling determines the pose. The page never scrolls itself. Reduced motion and no-scroll/no-animation environments show the intact logo; no video is required.

## Alternatives and trade-offs
- A composite is cheaper to store, but users asked for independent compositions rather than different zooms. Sequential fetching balances four images with first-load performance.
- Swiping alone hides navigation from keyboards and may fight the browser's native gestures. Named buttons permit the same actions without intercepting scrolling or zoom.
- A replay video preserves a fixed frame sequence but cannot naturally follow scroll position. Scroll scrubbing is reversible, but measuring where its journey ends needs a check on short and tall viewports.
