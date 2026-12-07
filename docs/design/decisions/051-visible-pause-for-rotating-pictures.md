# 051. The rotating trade pictures get a visible pause button
Status: accepted (replaces the keyboard-only control described in 049)
Date: 2026-12-07

## Context
The home page changes pictures by itself. The only stop control was 1x1 px with pointer events off, so keyboard users could reach it and touch users could not stop the movement at all. WCAG 2.2.2 asks for a way to pause content that moves by itself for more than five seconds.

## Decision
Show a 44 by 44 px pause button in the corner of the picture, drawn with CSS (bars, then a triangle once paused). Pressing it also clears the "paused because it has focus" state, so a second press resumes even though the button still has focus.

## Alternatives considered
- **Show it only on focus or hover:** keeps the clean look, but touch screens have no hover.
- **Remove automatic changes:** meets the guideline with no control, but loses the effect the redesign wanted, and there are no manual previous/next buttons to replace it.

## Consequences
- A visible control sits on the artwork, which 049 set out to avoid.
- The tests check the stylesheet and the behaviour in jsdom, which does no layout. How it looks and measures needs a real browser.
