# Design Review: Cited Constellations

> This review describes the previous interface. Its screenshots are in the git history.

Reviewed against: [the selected direction contract](./.impeccable/surfaces/web-src-app-tsx.md)
Philosophy: Cited Constellations — luxury dark editorial research workspace
Date: 2026-12-10

## Screenshots Captured

| Screenshot | Breakpoint | Description |
| --- | --- | --- |
| [`screenshots/review-workspace-desktop-1280.png`](./screenshots/review-workspace-desktop-1280.png) | Desktop (1280 × 800) | Ask-first workspace and contained citation graph |
| [`screenshots/review-workspace-tablet-768.png`](./screenshots/review-workspace-tablet-768.png) | Tablet (768 × 1024) | Stacked workspace and graph |
| [`screenshots/review-workspace-mobile-375.png`](./screenshots/review-workspace-mobile-375.png) | Mobile (375 × 812) | Single-column workspace |
| [`screenshots/review-workspace-evidence-desktop-1280.png`](./screenshots/review-workspace-evidence-desktop-1280.png) | Desktop (1280 wide) | Completed answer, citations, and selected paper |
| [`screenshots/review-library-desktop-1280.png`](./screenshots/review-library-desktop-1280.png) | Desktop (1280 wide) | Full paper library |
| [`screenshots/review-library-mobile-375.png`](./screenshots/review-library-mobile-375.png) | Mobile (375 wide) | Full paper library in a narrow layout |

## Summary

The interface reads as a deliberate research instrument: the restrained navy, ivory, brass palette and editorial typography support the chosen luxury direction, while the real citation graph gives it a distinctive focal point. The workspace and library reorganize cleanly at tablet and mobile widths. The main polish gap appears in the completed-answer state, where Markdown emphasis markers are visibly rendered as literal characters.

## Must Fix

None found in the captured states. The layout remains within the viewport at mobile width, the graph stays contained, and the selected-paper view presents real collection details.

## Should Fix

1. **Render answer emphasis instead of exposing Markdown syntax.** In [`web/src/App.tsx`](./web/src/App.tsx), `EvidenceAnswer` preserves answer text as plain spans while only turning `[E#]` markers into interactive citations. The selected-evidence capture visibly includes literal `**` around paper titles. Render the supported Markdown emphasis (and preserve citation interaction) so answers read as finished editorial content. See [`screenshots/review-workspace-evidence-desktop-1280.png`](./screenshots/review-workspace-evidence-desktop-1280.png).

## Could Improve

1. **Keep the graph bundle budget visible.** The production build reports a 500.18 kB uncompressed Three.js chunk (125.51 kB gzip). Lazy loading keeps it out of the initial route, but the graph remains the largest deferred asset; consider further splitting if startup or graph interaction performance becomes a concern.

## What Works Well

- The question form and answer remain primary; the graph supports exploration instead of taking over the page.
- Collection counts and graph groups orient the researcher without adding unsupported claims.
- The selected-paper state joins the graph to citation and entity details, while the paper index provides an alternate route through the collection.
- Tablet and mobile layouts stack content rather than compressing the desktop two-column workspace; mobile body text and interactive targets were previously checked against the 16 px and 44 px minimums.
- The captured graph uses in-collection citation links, matching the direction contract's requirement not to invent edges.
