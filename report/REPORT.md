# COMP 451 Project#2: Research Paper Analysis Agents

Group members: (names and student numbers)

## 1. System overview

The system answers research questions about the 25 assigned named entity recognition (NER) papers. Papers are turned into a Neo4j knowledge graph (KG) with Neo4j GraphRAG. Five agents, orchestrated by LangGraph, share one workflow state: they read the question, query the graph with generated Cypher when the question counts or ranks, retrieve text and graph evidence, write an answer with paper and passage citations, and check every sentence against the evidence. All models run locally through Ollama (LLM `qwen3:8b`, embeddings `nomic-embed-text`), so the project needs no API key. The interface is a Vite, React and TypeScript application with light and dark themes, served as a static build by the same Python server (FastAPI).

```
question -> Planner -+-----------------> Retriever -> Answerer -> Verifier -> answer with citations
                     +-> Graph query --+     |            ^            |
                         (text to Cypher)  Neo4j KG     +-- retry ---+  (unsupported sentences)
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
| **2 Retriever** | plan | numbered evidence `E1…En`, graph facts | Hybrid passage search (vector index plus full-text index, fused with reciprocal rank fusion), paper ranking with a title-match step for "which paper…" questions, Cypher queries for references, citations, shared citations, entities and relations; passages and graph facts are merged into one evidence list |
| **3 Answerer** | question, evidence | answer with `[E#]` tags, citations | Lists of papers, references and citing papers are rendered directly from the graph; prose answers (details, comparisons, results, limitations) are written by the LLM from the evidence only |
| **4 Verifier** | answer, evidence | verdict per sentence | A second LLM pass checks every sentence against the evidence it cites. If sentences are unsupported, the Answerer runs again once with that feedback; sentences still unsupported are removed |
| **5 Graph query** | question, graph schema | read-only Cypher query, result rows | For counting and ranking questions over the whole collection ("which datasets are used by the most papers?") the LLM writes one Cypher query from the schema and four worked examples. The query is checked (read clauses only, one statement, at most 25 rows), run in a read-only transaction with a 5 s limit, and repaired once from the database error. The rows become the first evidence items; if the query fails, the normal search answers |

Intents handled by the plan: `explore`, `details`, `references`, `cited_by`, `compare`, `graph_query`, `qa`. The workflow is a LangGraph state graph: a conditional edge after the Planner sends graph questions through the Graph query agent, and a conditional edge from the Verifier leads back to the Answerer.

## 4. Implementation

Python 3.11, `neo4j-graphrag` (KG construction), Neo4j 5 with APOC (Docker), LangGraph (orchestration), Ollama (LLM and embeddings), FastAPI (API with streaming of agent steps), Vite, React and TypeScript (interface). Paths are relative and commands are the same on Windows, macOS and Linux. The production build of the interface is committed, so running the project needs Docker, Ollama and Python only. `python -m paperagents selftest` checks the graph, the safety checks of the Graph query agent and the wiring of all agents in a few seconds without the LLM. Setup: `docker compose up -d`, `ollama pull` for the two models, `pip install -r requirements.txt`, `python -m paperagents load`, `python -m paperagents serve`.

The interface ("Veritas") is ask-first. The answer streams token by token while each agent reports its status and time; a trace panel shows the time per agent, the database queries (including any generated Cypher) and the model calls, and every `[E#]` tag opens the cited passage with its paper. Comparison questions add a table from the knowledge graph. A library page shows the 25 papers on a timeline and in a filterable table; each paper page lists its extracted entities, the relations between them and its citations inside the collection. A graph view puts one paper in the middle with the papers that cite it or that it cites, and an insights page charts the collection and the measured evaluation. Neo4j and Ollama status are always visible, and offline, empty and error states are explicit. The six demo questions are stored with their real answers and can be replayed without the GPU, which keeps the online demonstration safe.

## 5. Example interactions

(Outputs of the running system; shortened.)

**User:** I want to explore research papers about named entity recognition\
**System:** I found 8 papers in the collection that match *named entity recognition*. The most relevant ones: 1. Evaluating Pretrained Transformer-based Models on the Task of Fine-Grained Named Entity Recognition (COLING 2020) … 2. Neural Architectures for Named Entity Recognition (NAACL 2016) … 3. Locate and Label (ACL-IJCNLP 2021) …

**User:** Show me the details of the first paper\
**System:** The paper compares three transformer-based models (BERT, RoBERTa, XLNet) with two non-transformer models (CRF and BiLSTM-CNN-CRF) on fine-grained NER across multiple domains … [E1][E4] (6/6 sentences verified)

**User:** Which papers does this paper cite?\
**System:** The paper lists 25 references; 4 are in this collection: Contextual String Embeddings (2018), End-to-end Sequence Labeling via Bi-directional LSTM-CNNs-CRF (2016), the CoNLL-2003 shared task (2003), BERT (2019). Other references: Neural machine translation by jointly learning to align and translate (2014), …

**User:** Which papers in this collection cite that paper?\
**System:** No paper in the collection cites *Evaluating Pretrained Transformer-based Models on the Task of Fine-Grained Named Entity Recognition* (2020); only 8 of the other papers were published after it. It is linked to the collection through the papers it cites: BERT is also cited by GPT-NER, AdaBioBERT, Nested NER with LLMs, Span-level Graphs, LinkBERT and 10 more; the CoNLL-2003 task paper by GPT-NER, Locate and Label, LUKE and 11 more; … (Cypher over the `CITES` edges, no LLM)

**User:** Which papers cite the first one?\
**System:** 16 papers in the collection cite *BERT*: Pooled Contextualized Embeddings, DyGIE, SciBERT, LUKE, NER as Dependency Parsing, Pyramid, …

**User:** How do BERT and LUKE differ in how they represent entities?\
**System:** BERT represents entities through contextualized word representations and does not model entities explicitly; LUKE treats entities as independent tokens and computes their representations with entity-aware self-attention … [E8][E2] (8/8 sentences verified)

## 6. Evaluation

20 questions with known answers (`eval/questions.json`, run with `python -m paperagents evaluate`, full table in `eval/RESULTS.md`). 17 questions ask for a paper or compare two papers (the correct papers were chosen by reading the collection); 3 ask for citations, where the correct set is computed from the citation graph.

| Measure | Result |
|---|---|
| Correct paper retrieved as evidence | 79% |
| At least one correct paper cited in the answer | 14 of 17 questions |
| Answer sentences that carry a citation | 90% |
| Sentences the verifier finds supported by the cited evidence | 100% |
| Citation questions (cited by, references): precision / recall against the graph | 100% / 100% |
| Time per answer, median / slowest | 6.8 s / 15.6 s (RTX 3060 Ti, 8B model) |

Failures are retrieval misses, not invented claims: in all four failed questions the right paper was not among the passages the retriever found (for example "which paper pretrains a language model on scientific text", where SciBERT is described with generic words), and the answer then cited other papers. Adding the best passage of the four best-matching papers to every open question raised retrieved evidence from 76% to 79%. Citation questions are exact because they are answered by Cypher over the `CITES` edges, not by the model. The verifier reads its own system's output, so 100% means consistent with the evidence, not true in general.

## 7. Limitations and next steps

- Entity extraction by an 8B model misses some chunks (48 of 439 chunks returned an unusable format and gave no entities; the passage and its embedding stay in the graph). A larger model would give a denser graph.
- A question that mixes two tasks, such as "which papers cite BERT and what do they say about its limits", is answered for its main intent only.
- Reference parsing is deterministic and tuned for the author-year style of ACL papers; entries of other styles may be split imperfectly.
- The verifier is an LLM check, not a proof; it lowers but does not remove wrong claims.
- Graph query answers count papers whose text *mentions* an entity, and entity names are not fully unified ("ACE 2005" and "ACE2005"), so counts are approximate; the generated Cypher is shown in the interface so it can be checked.
