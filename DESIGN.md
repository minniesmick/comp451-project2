# Design: Veritas

## Direction

A premium, quiet research workspace. Evidence is the main subject; decoration stays out of the way.

## Visual system

- Night theme by default (warm near-black, amber accent); ivory theme as the alternative. All colours are tokens in `web/src/tokens.css`.
- Lux Caslon for page titles, Source Serif for answers and paper titles, Source Sans for the interface, Source Code for measurements. Fonts are bundled, so nothing loads from the network.
- One colour per research group (general, nested, biomedical), used in the same way everywhere.
- Motion is short and shows state: entering content, the running agent, chart growth. `prefers-reduced-motion` switches it off.

## Views

Ask, Library, Paper, Graph, Insights, Demos and Presentation mode. Routes use the URL hash.

## Rules

- Show only values that come from the backend. Do not invent figures.
- Agents run one after another; the interface must not show them as parallel.
- A dataset count is a mention in the text, not proof of an evaluation.
