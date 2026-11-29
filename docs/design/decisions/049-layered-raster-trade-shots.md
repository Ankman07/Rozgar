# 049. Keep the painted trade art and motion as separate layers
Status: accepted for frontend review
Date: 2026-11-29

The landing hero needed anime-style art with no visible playback chrome. Four separately composed, responsive raster illustrations carry the art direction; overlays make the work itself move. Fit the overlays to a stable 6:5 field and animate the complete outgoing/entering scene together. A still mode drops overlays and later image requests altogether.

An animated raster or video could provide richer changes in the figure pose, but would make the initial download heavier and the still alternative more complicated. SVG overlays are restricted to scene effects; the character illustrations remain raster. The keyboard-only pause and mouse hover preserve an interruption mechanism without an on-screen control bar.
