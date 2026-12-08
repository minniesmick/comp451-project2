# COMP 451 Project#2: Research Paper Analysis Agents

Group members: (names and student numbers)

## 1. System overview

The system answers research questions about the 25 assigned named entity recognition (NER) papers. Papers are turned into a Neo4j knowledge graph (KG) with Neo4j GraphRAG. Four agents, orchestrated by LangGraph, share one workflow state: they read the question, retrieve text and graph evidence, write an answer with paper and passage citations, and check every sentence against the evidence. All models run locally through Ollama (LLM `qwen3:8b`, embeddings `nomic-embed-text`), so the project needs no API key. The interface is a Next.js application served by the same Python server (FastAPI).

```
question -> Planner -> Retriever -> Answerer -> Verifier -> answer with citations
                          |            ^            |
                    Neo4j KG + texts   +-- retry ---+  (unsupported sentences)
```

## 2. Knowledge graph

**Construction.** The 25 PDFs are downloaded from ACL Anthology and converted to text. The reference section is separated from the body. The body is split into 2,000-character chunks (200 overlap) and processed by `SimpleKGPipeline` of `neo4j-graphrag`: every chunk is embedded, and the LLM extracts entities and relations that must follow a fixed schema. Entities with the same label and name are merged across papers (entity resolution through APOC). The reference lists are parsed without an LLM; a reference entry is linked to a collection paper when it contains that paper's title.

**Schema.**

| Node | Meaning | Main properties |
|---|---|---|
| `Paper` | one of the 25 papers | id, title, authors, venue, year, topic group |
| `Reference` | one entry of a reference list | title, year, raw text |
| `Chunk`, `Document` | text passages and their source | text, embedding, paper_id, index |
| `ModelArchitecture`, `ResearchMethod` | named models, techniques, training strategies | name, description |
| `Dataset`, `ResearchTask`, `EvaluationMetric` | corpora, tasks, measures | name |
| `ExperimentalResult` | a reported score | name, value, description |
| `ResearchLimitation` | a weakness stated by the authors | name, description |

| Relationship | Meaning |
|---|---|
| `(Paper)-[:CITES]->(Paper)` | citation inside the collection |
| `(Paper)-[:HAS_REFERENCE]->(Reference)-[:IS_PAPER]->(Paper)` | full reference list, resolved to collection papers where possible |
| `(Paper)-[:HAS_CHUNK]->(Chunk)`, `(Chunk)-[:NEXT_CHUNK]->(Chunk)` | text layer |
| `(entity)-[:FROM_CHUNK]->(Chunk)`, `(Paper)-[:MENTIONS]->(entity)` | provenance of every extracted fact |
| `BASED_ON`, `OUTPERFORMS` | between models and methods |
| `EVALUATED_ON`, `APPLIED_TO`, `HAS_LIMITATION` | model or method to dataset, task, limitation |
| `ACHIEVED_BY`, `ON_DATASET`, `MEASURED_BY` | result to model, dataset, metric |

**Size.** 25 papers, 439 chunks, 971 reference entries, 101 citations inside the collection, about 2,900 extracted entities and 2,800 relations. Building takes about 85 minutes on one RTX 3060 Ti; the finished graph is exported to `export/graph.jsonl` and loads in about 30 seconds without any LLM.

## 3. Agents

All agents read and write the same `State` (question, memory, plan, evidence, graph facts, answer, citations, verification, trace).

| Agent | Input | Output | Responsibility |
|---|---|---|---|
| **1 Planner** | question, conversation memory | plan: intent, papers, topic, subtasks, agents to run | Interprets the question with the LLM, resolves "the first paper" or "this paper" through the memory of the last list, splits complex questions into up to three subtasks, decides which agents are needed (the verifier is skipped for pure list answers) |
| **2 Retriever** | plan | numbered evidence `E1…En`, graph facts | Hybrid passage search (vector index plus full-text index, fused with reciprocal rank fusion), paper ranking, Cypher queries for references, citations, entities and relations; passages and graph facts are merged into one evidence list |
| **3 Answerer** | question, evidence | answer with `[E#]` tags, citations | Lists of papers, references and citing papers are rendered directly from the graph; prose answers (details, comparisons, results, limitations) are written by the LLM from the evidence only |
| **4 Verifier** | answer, evidence | verdict per sentence | A second LLM pass checks every sentence against the evidence it cites. If sentences are unsupported, the Answerer runs again once with that feedback; sentences still unsupported are removed |

Intents handled by the plan: `explore`, `details`, `references`, `cited_by`, `qa`. The workflow is a LangGraph state graph with a conditional edge from the Verifier back to the Answerer.

## 4. Implementation

Python 3.11, `neo4j-graphrag` (KG construction), Neo4j 5 with APOC (Docker), LangGraph (orchestration), Ollama (LLM and embeddings), FastAPI (API with streaming of agent steps), Next.js with Motion and d3-force (interface). Paths are relative and commands are the same on Windows, macOS and Linux. The production build of the interface is committed, so running the project needs Docker, Ollama and Python only. Setup: `docker compose up -d`, `ollama pull` for the two models, `pip install -r requirements.txt`, `python -m paperagents load`, `python -m paperagents serve`.

The interface shows the answer, the passage behind every citation, the four agents working in sequence (with time per agent), and a map of the 25 papers whose lines are the citations. The papers returned by an answer are lit on the map.

## 5. Example interactions

(Outputs of the running system; shortened.)

**User:** I want to explore research papers about named entity recognition
**System:** I found 8 papers in the collection that match *named entity recognition*. The most relevant ones: 1. Evaluating Pretrained Transformer-based Models on the Task of Fine-Grained Named Entity Recognition (COLING 2020) … 2. Neural Architectures for Named Entity Recognition (NAACL 2016) … 3. Locate and Label (ACL-IJCNLP 2021) …

**User:** Show me the details of the first paper
**System:** The paper compares three transformer-based models (BERT, RoBERTa, XLNet) with two non-transformer models (CRF and BiLSTM-CNN-CRF) on fine-grained NER across multiple domains … [E1][E4] (6/6 sentences verified)

**User:** Which papers does this paper cite?
**System:** The paper lists 25 references; 4 are in this collection: Contextual String Embeddings (2018), End-to-end Sequence Labeling via Bi-directional LSTM-CNNs-CRF (2016), the CoNLL-2003 shared task (2003), BERT (2019). Other references: Neural machine translation by jointly learning to align and translate (2014), …

**User:** Which papers in this collection cite BERT?
**System:** 16 papers in the collection cite BERT: Pooled Contextualized Embeddings, DyGIE, SciBERT, LUKE, NER as Dependency Parsing, Pyramid, … (from the `CITES` edges)

**User:** How do BERT and LUKE differ in how they represent entities?
**System:** BERT represents entities through contextualized word representations and does not model entities explicitly; LUKE treats entities as independent tokens and computes their representations with entity-aware self-attention … [E8][E2] (8/8 sentences verified)

## 6. Limitations and next steps

- Entity extraction by an 8B model misses some chunks (48 of 439 chunks returned an unusable format and gave no entities; the passage and its embedding stay in the graph). A larger model would give a denser graph.
- A question that mixes two tasks, such as "which papers cite BERT and what do they say about its limits", is answered for its main intent only.
- Reference parsing is deterministic and tuned for the author-year style of ACL papers; entries of other styles may be split imperfectly.
- The verifier is an LLM check, not a proof; it lowers but does not remove wrong claims.
