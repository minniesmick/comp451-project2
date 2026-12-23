<a id="top"></a>

<div align="right">

🇹🇷 [Türkçe](./README_Tr.md)

</div>

<div align="center">

# Veritas

**Ask questions your papers can prove.**

![Version](https://img.shields.io/badge/version-0.1.0-ec9147?style=flat-square)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20macOS%20%7C%20Linux-555?style=flat-square)
![Stack](https://img.shields.io/badge/stack-FastAPI%20%2B%20LangGraph%20%2B%20Neo4j%20%2B%20React-3d85e0?style=flat-square)
![Python](https://img.shields.io/badge/python-3.11%2B-3776ab?style=flat-square)
![Node](https://img.shields.io/badge/node-20%2B%20(optional)-5fa04e?style=flat-square)
![License](https://img.shields.io/badge/license-MIT-e0aaff?style=flat-square)
![MEF University](https://img.shields.io/badge/MEF%20University-COMP%20451%20course%20project-0b2f5b?style=flat-square)

> A multi-agent research assistant over 25 named entity recognition papers. It runs fully on your own machine, with no API key and no cost. COMP 451 Project 2 at MEF University, instructor Şeniz Demir.

</div>

## Contents

- [Overview](#overview)
- [Features](#features)
- [Screenshots](#screenshots)
- [Tech stack](#tech-stack)
- [Prerequisites](#prerequisites)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [Configuration](#configuration)
- [Development](#development)
- [Build](#build)
- [Project structure](#project-structure)
- [Evaluation](#evaluation)
- [Troubleshooting](#troubleshooting)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [Authors](#authors)
- [License](#license)

## Overview

A Neo4j knowledge graph is built from the paper collection with Neo4j GraphRAG. Five LangGraph agents share one workflow state: they plan, query the graph, retrieve passages, write an answer with citations and check each sentence. The project is for students and researchers who want answers they can trace.

```
question ──► Planner ──┬──────────────────────► Retriever ──► Answerer ──► Verifier ──► answer + citations
              (LLM)    └─► Graph query (LLM ─┘     passages +     (LLM)        (LLM)          ▲        │
                           writes Cypher)          graph (Neo4j)                 └── unsupported claims ┘ (one retry)
```

## Features

### Answers

- Streamed answers with each agent's real status and time.
- Every `[E#]` tag opens the cited passage.
- Unsupported sentences are sent back once, then removed.
- Comparison questions add a table from the knowledge graph.
- Read-only, checked Cypher for counting and ranking questions.

### Exploring the collection

- Library with a timeline, filters and a page per paper.
- Citation graph centred on one paper, grouped by research area.
- Insights charts, recorded demo replays and a four-slide presentation mode.

### Interface

- Night theme (default) and ivory theme, bundled fonts.
- `Ctrl+K` command palette, `/` to focus the question box.

## Screenshots

**Ask**

![Ask](screenshots/ask.png)

**Answer with evidence**

![Answer with evidence](screenshots/answer-evidence.png)

**Paper library**

![Paper library](screenshots/library.png)

**Citation graph**

![Citation graph](screenshots/graph.png)

**Paper page**

![Paper page](screenshots/paper.png)

**Insights**

![Insights](screenshots/insights.png)

**Presentation mode**

![Presentation mode](screenshots/presentation.png)

**Mobile**

<img src="screenshots/mobile.png" alt="Mobile" width="300" />

## Tech stack

| Layer | Technology |
|---|---|
| Agents | LangGraph, Python 3.11+ |
| Knowledge graph | Neo4j 5.26 with APOC, `neo4j-graphrag` |
| Models | Ollama: `qwen3:8b`, `nomic-embed-text` |
| API | FastAPI, Uvicorn |
| Interface | React 19, TypeScript, Vite 6, lucide-react |

The browser talks to FastAPI over HTTP. `POST /api/ask` streams newline-delimited JSON events (`step`, `token`, `reset`, `answer`, `error`). FastAPI talks to Neo4j over Bolt and to Ollama over HTTP.

## Prerequisites

| Requirement | Version | Notes |
|---|---|---|
| Docker | current | runs Neo4j |
| Ollama | current | about 5.3 GB of models |
| Python | 3.11+ | |
| Node.js | 20+ | only to rebuild the interface |

## Quick start

```bash
git clone https://github.com/minniesmick/comp451-project2.git
cd comp451-project2
docker compose up -d                        # Neo4j with APOC, http://localhost:7474
ollama pull qwen3:8b                        # the LLM, about 5 GB
ollama pull nomic-embed-text                # the embedding model, about 270 MB
```

```bash
python -m venv .venv
.venv/Scripts/activate                      # Windows; macOS / Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
```

```bash
python -m paperagents download              # the 25 PDFs from ACL Anthology and their text
python -m paperagents load                  # ready-made knowledge graph (minutes)
python -m paperagents doctor                # checks Neo4j, Ollama, models and graph
python -m paperagents serve                 # http://localhost:8000
```

To build the graph yourself instead of loading it, run `python -m paperagents build` (about 1.5 hours with an 8B model on one GPU; finished papers are skipped on restart). `python -m paperagents export` writes the graph for others. `python -m paperagents refresh` repeats only the steps without an LLM: the reference lists, and the check that removes example names of the schema (such as GENIA) from papers that never mention them.

Ask without the interface: `python -m paperagents ask "Which papers use LUKE-style entity embeddings?"`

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
| Graph query | question | Cypher query, result rows | for counting and ranking questions over the whole collection the LLM writes one read-only Cypher query from the graph schema; it is checked, run in a read transaction with a time limit and repaired once from the database error |
| Verifier | answer, evidence | per-sentence verdict | LLM fact check of every sentence against the evidence it cites; unsupported sentences send the work back to the Answerer once, then they are removed |

Intents: `explore` (papers about a topic), `details` (one paper), `references` (what a paper cites), `cited_by` (who cites it), `compare` (two or more papers), `graph_query` (counts and rankings, e.g. "which datasets are used by the most papers"), `qa` (anything else).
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

## Configuration

Defaults work as they are. To change one, copy `.env.example` to `.env`.

```ini
NEO4J_URI=bolt://localhost:7687
NEO4J_USER=neo4j
NEO4J_PASSWORD=paperagents
OLLAMA_HOST=http://localhost:11434
LLM_MODEL=qwen3:8b
EMBED_MODEL=nomic-embed-text
EMBED_DIM=768
NEO4J_HTTP_PORT=7474
NEO4J_BOLT_PORT=7687
```

| Key | Meaning |
|---|---|
| `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD` | database connection |
| `OLLAMA_HOST` | Ollama address |
| `LLM_MODEL` | model that plans, writes and verifies |
| `EMBED_MODEL`, `EMBED_DIM` | embedding model and vector size; rebuild the graph after a change |
| `NEO4J_HTTP_PORT`, `NEO4J_BOLT_PORT` | host ports used by Docker Compose |

The `data/` folder holds PDFs, texts and Neo4j files. It can be a symlink or junction to another disk.

## Development

| Service | Port |
|---|---|
| Interface and API (`serve`) | 8000 |
| Vite development server | 5173, proxies `/api` to 8000 |
| Neo4j browser / Bolt | 7474 / 7687 |
| Ollama | 11434 |

Run `python -m paperagents serve`, then `npm run dev` in `web/`.

- New view: add a file in `web/src/views/`, then a route and navigation entry in `web/src/App.tsx`.
- New API route: add it in `paperagents/server.py`, then a client call in `web/src/api.ts`.
- Show only values that come from the backend. Agents run one after another.
- Check changes with `python -m paperagents selftest` (graph, safety checks and agent wiring, no LLM).

## Build

The built interface is committed in `web/out`, so Node is not needed to run the project. To rebuild it:

```bash
cd web
npm ci
npm run build
```

## Project structure

```text
paperagents/            # Python package
  agents/               # the agents
    planner.py          # plan and subtasks
    graph_query.py      # read-only Cypher for counts and rankings
    retriever.py        # passages and graph facts
    answerer.py         # answer with citations
    verifier.py         # sentence check
    workflow.py         # LangGraph orchestration
  server.py             # FastAPI and static files
  kg.py                 # graph build, export, load
web/
  src/                  # interface source
  out/                  # committed build
export/                 # ready-made graph and demo answers
eval/                   # 20 questions and latest results
report/                 # course report
screenshots/            # images in this file
papers.json             # the 25 papers
docker-compose.yml      # Neo4j 5 + APOC
```

## Evaluation

Latest run with `qwen3:8b` on 20 questions ([eval/RESULTS.md](eval/RESULTS.md)). Run again with `python -m paperagents evaluate`; `python -m paperagents demo-record` records the demo answers.

| Measure | Result |
|---|---|
| Gold paper retrieved as evidence | 100% |
| Answer sentences carrying a citation | 91% |
| Sentences the verifier supports | 100% |
| Citation precision / recall (3 questions) | 100% / 100% |
| Median latency (Apple M3 Pro) | 38.8 s |

## Troubleshooting

- `doctor` prints what is missing and the command that fixes it.
- The first Neo4j start needs internet once, to download APOC.
- The first question loads the model into the GPU and can take over a minute. Ask one question before a demo.
- After changing the embedding model, rebuild the graph.

## Roadmap

- [ ] Merge dataset spelling variants such as "ACE 2005" and "ACE2005"
- [ ] Extend the citation evaluation beyond 3 questions
- [ ] Automated interface tests

## Contributing

Fork or branch, commit, push, then open a pull request to `main`. Run `python -m paperagents selftest` and `npm run build` first.

## Authors

- Alper Yusuf Yaman ([@minniesmick](https://github.com/minniesmick))
- Derin Yayımlı
- Zeynep Çakır
- Ceyda Akgün

Course: COMP 451 (Fall 2026), MEF University. Instructor: Şeniz Demir. This is a student project, not an official MEF University product.

## License

Licensed under the MIT License. See [LICENSE](./LICENSE). The papers belong to their authors and publishers.

<div align="center">
  <sub>Every claim is linked to its source.</sub>
  <br/><br/>
  <a href="#top">↑ back to top</a>
</div>
