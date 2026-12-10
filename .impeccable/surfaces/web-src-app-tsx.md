---
version: 1
slug: "web-src-app-tsx"
primary_target: "web/src/App.tsx"
related_targets: ["web/src/main.tsx","web/src/components/ConstellationGraph.tsx","web/src/styles/tokens.css","web/src/api.ts"]
---

Scope and mode: The local web research workspace at `/`; Operate.
Audience and task: COMP 451 students and NER researchers explore the 25-paper collection, ask research questions, and inspect cited evidence.
Action and proof: Ask first, then trace the answer to real papers and passages; explore real in-collection citations and paper metadata through the local API.
Constraints: Preserve the Python API, Neo4j/Ollama workflow, six recorded demo questions, and explicit loading, empty, offline, and error states. Do not invent graph edges, papers, metrics, or research claims. The 3D graph must have an accessible list fallback.
Chosen direction and memorable moment: Cited Constellations, chosen by the user. A selected paper and its real citation links illuminate within a contained scientific star-chart graph; selecting a node opens the paper's details.
Unresolved decisions: None that block implementation; use the existing API and data as the source of truth.

## Direction contract

THESIS: Make the collection's real citation relationships spatially explorable while keeping the research question and answer primary; refuse a graph that invents relationships.

OWN-WORLD: Deep chart navy (#0a1422), warm paper ivory (#e6dfce), restrained coral (#d4775d), brass (#d3aa70), and slate (#50627a). Use fine coordinate rules, editorial serif display type, precise sans-serif reading text, and tabular microtype.

STORY: The researcher asks first, reads a cited answer, then follows a selected paper into its real citation neighborhood. Group and year orient the star field; only database citation links connect papers.

FIRST VIEWPORT: A compact navigation rail frames an ask-first workspace. The central column holds the prompt, saved demo questions, and streamed agent answer. A contained 3D constellation occupies the right panel with group/year orientation, citation edges, a selected-paper detail, and a readable paper-list alternative. Keep service status visible.

FORM: Cited Constellations, the user's chosen challenger from the first re-roll hand; seed:eaf40460c3908974.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
