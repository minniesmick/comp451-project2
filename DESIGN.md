# Design: Cited Constellations

## Direction

The user-selected direction is **Cited Constellations**: a luxury, dark research workspace that makes the collection's real citation relationships spatially explorable without letting the graph outrank the research question and its evidence.

The implementation follows the direction contract in [`.impeccable/surfaces/web-src-app-tsx.md`](./.impeccable/surfaces/web-src-app-tsx.md). The Python API and local Neo4j/Ollama workflow remain the sources of truth; paper records and citation edges are not fabricated.

## Visual system

- Deep chart navy grounds the workspace; warm paper ivory carries editorial headings and reading content.
- Restrained brass and coral accents distinguish actions and research groups; slate lines and coordinate rules provide structure.
- Editorial serif display type contrasts with precise sans-serif reading text and compact monospaced metadata.
- A compact navigation rail frames the ask-first workspace. On wide screens, the question and answer occupy the primary column while the contained citation constellation sits alongside them.
- On narrow screens, navigation and workspace content stack into a single readable column.

## Interaction

1. Ask a question or replay one of the recorded demo questions.
2. Read the answer and follow its evidence citations.
3. Select a graph node or paper-list item to inspect the paper and its real in-collection citation neighborhood.
4. Browse and filter the 25-paper collection in the library.

The graph has a readable paper-list alternative for keyboard and non-3D access. Service state and loading, empty, offline, and error states remain part of the interface.

## Review captures

The review captures are saved under [`screenshots/`](./screenshots/). Each filename records the view and viewport; the evidence capture also records the selected-paper state.

| File | Viewport | State |
| --- | --- | --- |
| [`review-workspace-desktop-1280.png`](./screenshots/review-workspace-desktop-1280.png) | 1280 × 800 | Workspace, empty question |
| [`review-workspace-tablet-768.png`](./screenshots/review-workspace-tablet-768.png) | 768 × 1024 | Workspace, responsive stack |
| [`review-workspace-mobile-375.png`](./screenshots/review-workspace-mobile-375.png) | 375 × 812 | Workspace, mobile |
| [`review-workspace-evidence-desktop-1280.png`](./screenshots/review-workspace-evidence-desktop-1280.png) | 1280 × 800 | Answer, evidence, and selected paper |
| [`review-library-desktop-1280.png`](./screenshots/review-library-desktop-1280.png) | 1280 wide | Full paper library |
| [`review-library-mobile-375.png`](./screenshots/review-library-mobile-375.png) | 375 wide | Full paper library, mobile |
