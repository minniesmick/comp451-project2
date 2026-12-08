# Paper agents

A multi-agent research assistant for the COMP 451 Project#2 paper collection (25 papers on named entity recognition).
A Neo4j knowledge graph is built automatically with **Neo4j GraphRAG**, four **LangGraph** agents share one workflow state, and a
local LLM (Ollama) writes answers that cite papers and passages. Everything runs on your own machine: no API key, no cost.

```
question ──► Planner ──► Retriever ──► Answerer ──► Verifier ──► answer + citations
              (LLM)      passages +     (LLM)        (LLM)          ▲        │
                         graph (Neo4j)                 └── unsupported claims ┘ (one retry)
```

## Quick start

You need **Docker**, **Ollama** and **Python 3.11+**. The commands are the same on Windows, macOS and Linux.

```
docker compose up -d                           # Neo4j (with APOC), http://localhost:7474
ollama pull qwen3:8b                           # the LLM (about 5 GB)
ollama pull nomic-embed-text                   # the embedding model (about 270 MB)

python -m venv .venv
python -m pip install -r requirements.txt      # use .venv\Scripts\python on Windows, .venv/bin/python elsewhere

python -m paperagents download                 # the 25 PDFs from ACL Anthology, plus their text
python -m paperagents load                     # ready-made knowledge graph from export/graph.jsonl (minutes)
python -m paperagents doctor                   # checks Neo4j, Ollama, models and graph
python -m paperagents serve                    # open http://localhost:8000
```

Build the graph yourself instead of loading it: `python -m paperagents build` (about 1.5 hours with an 8B model on one GPU; it can be
stopped and started again, finished papers are skipped). `python -m paperagents export` writes the graph for others to load.

Evaluation and demo helpers:

```
python -m paperagents evaluate       # 20 questions with known answers, writes eval/RESULTS.md (about 4 minutes)
python -m paperagents demo-record    # answer the six demo questions for real and store them in export/demo.jsonl
```

Ask without the interface: `python -m paperagents ask "Which papers use LUKE-style entity embeddings?"`

### Settings

Defaults work as they are. To change something copy `.env.example` to `.env` (Neo4j password, model names, ports).
The `data/` folder holds PDFs, texts and the Neo4j files; it can be a symlink or junction to another disk.

## How it works

### Knowledge graph

| Layer | Built by | Nodes | Relationships |
|---|---|---|---|
| Collection | `papers.json` | `Paper` (title, authors, venue, year, topic group) | |
| Citations | reference lists of the PDFs, parsed without an LLM | `Reference` | `(Paper)-[:HAS_REFERENCE]->(Reference)`, `(Reference)-[:IS_PAPER]->(Paper)`, `(Paper)-[:CITES]->(Paper)` |
| Text | `SimpleKGPipeline` of Neo4j GraphRAG | `Document`, `Chunk` (with embedding) | `HAS_CHUNK`, `NEXT_CHUNK`, `FROM_CHUNK` |
| Concepts | the same pipeline, entity extraction by the LLM against a fixed schema | `ModelArchitecture`, `ResearchMethod`, `Dataset`, `ResearchTask`, `EvaluationMetric`, `ExperimentalResult`, `ResearchLimitation` | `BASED_ON`, `EVALUATED_ON`, `APPLIED_TO`, `OUTPERFORMS`, `MEASURED_BY`, `ACHIEVED_BY`, `ON_DATASET`, `HAS_LIMITATION`, and `(Paper)-[:MENTIONS]->(entity)` |

Entities with the same label and name are merged across papers (entity resolution), so one `Dataset` node such as CoNLL-2003 links all papers that use it.
Citations are extracted deterministically: a reference entry counts as a citation of a collection paper when it contains that paper's title.

### Agents

| Agent | Input | Output | Work |
|---|---|---|---|
| Planner | question, conversation memory | plan: intent, papers, topic, subtasks, agents to run | LLM reads the question, resolves "the first paper" or "this paper", splits the question into subtasks, decides whether verification is needed |
| Retriever | plan | evidence list `E1…En`, graph facts | hybrid search over passages (vector + full text, reciprocal rank fusion), Cypher over the graph (references, citations, entities, relations) |
| Answerer | question, evidence | answer with `[E#]` tags, citations | lists come straight from the graph; prose answers are written by the LLM from the evidence only |
| Verifier | answer, evidence | per-sentence verdict | LLM fact check of every sentence against the evidence it cites; unsupported sentences send the work back to the Answerer once, then they are removed |

Intents: `explore` (papers about a topic), `details` (one paper), `references` (what a paper cites), `cited_by` (who cites it), `qa` (anything else, including comparisons).
All agents read and write the same `State` (`paperagents/agents/state.py`), orchestrated by LangGraph (`paperagents/agents/workflow.py`).

### Example conversation

```
User:   I want to explore research papers about named entity recognition
System: I found 8 papers in the collection that match named entity recognition. The most relevant ones: 1. Pooled Contextualized Embeddings …
User:   Show me the details of the first paper
System: (summary with [E#] citations, 8/8 sentences verified)
User:   Which papers does this paper cite?
System: lists its references; those inside the collection are marked
User:   Which papers in this collection cite that paper?
System: the papers with a CITES edge to it
```

## Interface: Paper Ops

Next.js with Motion (`web/`).

- **Server hall:** every paper is a server in a data hall (three rooms: general, nested, biomedical NER). Servers that answered a question light up and data packets run along their citation cables.
- **Knowledge graph view:** click a server to see what the graph holds for that paper (models, methods, datasets, tasks, metrics, results, limitations) and the relations between them. Click an entity, for example the dataset CoNLL-2003, to see every other paper that mentions it and jump there.
- **Analysts:** four animal emblems in jewel tones, each with a role chip: Owl (planner), Falcon (retriever), Fox (answerer) and Lynx (verifier). They wake up when the page opens and show which agent is working while the question moves along the agent line.
- **Answers:** streamed token by token from the model; comparison questions come with a table of graph facts first; every citation opens its passage in the evidence panel; "under the hood" lists the plan, the time of every agent, the hybrid searches with their scores, the Cypher queries and the model calls.
- **Demo mode:** `▶ run demo` plays the six demo questions from `export/demo.jsonl` at the recorded speed (no GPU needed). If a live answer fails during a demo question, the stored answer is played instead.
- **Projector mode:** key `P` or the button in the top bar: full screen, larger type, higher contrast. `Esc` leaves.

The production build is committed in `web/out` and served by the Python server, so **Node is not needed to run the project**.
For development: `pnpm install` in `web/`, start `python -m paperagents serve`, then `pnpm dev` (port 3000, `/api` is proxied to port 8000). `pnpm build` rewrites `web/out`.
Animated icons come from the team's icon set (`web/src/icons`); the animal emblems are drawn in SVG (`web/src/components/Mascot.tsx`).

## Repository

```
paperagents/          Python package: config, papers, citations, kg (build, export, load), llm, db, doctor, server
paperagents/agents/   planner, retriever, answerer, verifier, workflow (LangGraph), tools, state
web/                  Next.js interface (source) and web/out (static build)
export/graph.jsonl    ready-made knowledge graph with embeddings
export/demo.jsonl     stored answers of the demo questions
eval/                 20 evaluation questions and the latest results
papers.json           the 25 papers, with links
docker-compose.yml    Neo4j 5 with APOC
```

## Troubleshooting

- `doctor` prints what is missing and the command that fixes it.
- Neo4j does not start the first time: the APOC plugin is downloaded on start, so an internet connection is needed once.
- Slow answers: the first question loads the model into the GPU; later ones take a few seconds.
- A different model works too: set `LLM_MODEL` (and `EMBED_MODEL`, `EMBED_DIM`) in `.env`. The graph must be rebuilt after changing the embedding model.

Course project for COMP 451 (Fall 2026), MEF University. It is a student project and not an official MEF University product.
