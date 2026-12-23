# Veritas: Research Paper Analysis Agents

COMP 451 Introduction to Natural Language Processing, Fall 2026, Project 2

| Group member |
|---|
| Alper Yusuf Yaman |
| Ceyda Akgün |
| Derin Yayımlı |
| Zeynep Çakır |

## 1. System architecture

Veritas answers research questions about the 25 assigned named entity recognition (NER) papers. The papers are turned into a Neo4j knowledge graph with Neo4j GraphRAG. Five agents, orchestrated by LangGraph, then plan the work, query the graph, retrieve text and graph evidence, write a cited answer and check each sentence of written answers against that evidence. All models run locally through Ollama: `qwen3:8b` as the LLM and `nomic-embed-text` for embeddings. No API key is needed.

![Figure 1. Agent workflow. The Verifier is skipped for lists of papers and citations.](figures/architecture.png){width=16.5cm}

The graph is the persistent source of structured knowledge (who cites whom, which model is evaluated on which dataset). The passages supply the detail that a graph cannot hold. Both end up in one numbered evidence list, so the answer can cite either.

## 2. Knowledge graph

**Schema.** Figure 2 shows the node types and relationships. They cover all concepts suggested in the assignment: papers, methods, model architectures, datasets, tasks, metrics, results, limitations and references. Every extracted concept keeps a `FROM_CHUNK` link, so a fact can be traced to the passage it came from.

![Figure 2. Graph schema. Green: papers and references. Grey: text layer. Blue and orange: concepts extracted by the LLM.](figures/schema.png){width=16cm}

**Construction.** The graph is built automatically in three layers:

1. **Papers and citations.** `Paper` nodes come from the assigned list. Reference lists are parsed with rules, not with the LLM. An entry becomes a `CITES` edge when it contains, exactly or almost exactly, the title of a collection paper.
2. **Text.** Each paper body is split into 2,000-character chunks with an overlap of 200, and every chunk is embedded.
3. **Concepts.** `SimpleKGPipeline` of `neo4j-graphrag` asks the LLM for entities and relations that follow our schema. Entities with the same label and name are merged across papers. The LLM sometimes copies an example name from our schema description, such as GENIA, into its output for a paper that never mentions it. A rule-based check compares these names with the paper text and removed 24 such links.

**Size.** 25 papers, 431 chunks, 953 reference entries, 104 citations inside the collection, 2,869 extracted entities and 2,737 relations between them. Building takes about 85 minutes on an RTX 3060 Ti. The finished graph is stored in `export/graph.jsonl` and loads without an LLM.

## 3. Agent responsibilities

All agents share one typed state: question, conversation memory, plan, evidence, graph facts, answer, citations, verification result and trace. Each agent returns only the fields it is responsible for; the Verifier may also remove unsupported sentences from the answer.

| Agent | Input | Output | Responsibility |
|-----------|------------|---------------|------------------------------------|
| **1 Planner** | question, memory | intent, papers, subtasks, agents to run | Interprets the question with the LLM, resolves phrases such as "the first paper", and proposes up to three subtasks |
| **2 Retriever** | plan | evidence list `E1…En`, graph facts | Combines vector and full-text passage search (reciprocal rank fusion) with Cypher lookups of references, citations and concepts |
| **3 Answerer** | question, evidence | answer with `[E#]` tags | Writes prose from the evidence only. Entries of paper and citation lists are copied from the graph, so the LLM cannot invent one |
| **4 Verifier** | answer, evidence | list of unsupported sentences | Checks each sentence with a second LLM call. Unsupported sentences go back to the Answerer once and are then removed |
| **5 Graph query** | question, schema | Cypher query, result rows | Writes one Cypher query for counting and ranking questions, for example "How many papers of each research group cite the BERT paper?" |

The Planner assigns one of seven intents: `explore`, `details`, `references`, `cited_by`, `compare`, `graph_query` or `qa`. The intent decides the path. LangGraph has conditional edges after the Planner (graph query or not), after the Answerer (verify or finish) and after the Verifier (retry or finish).

**Safety of generated Cypher.** A query must be a single statement with read clauses only and returns at most 25 rows. It runs in a read-only transaction with a five-second limit. A failing query is repaired once using the database error. If it still fails, the system falls back to passage search.

## 4. Implementation details

The backend is Python 3.11 with `neo4j-graphrag`, LangGraph and FastAPI. Neo4j 5.26 runs in Docker with the APOC plugin. The interface is written in React and TypeScript, and its build is committed, so Node is not needed to run the project.

The interface streams the answer and shows the status and time of every agent. Each `[E#]` tag opens the cited evidence. Comparison questions also show a table of graph facts. A trace panel shows the time of each agent and the database queries, including generated Cypher (Figure 3). Other views show the paper library, the citation graph and charts of the collection. Six recorded questions can be replayed without a GPU.

After installation, the system starts with four commands: `docker compose up -d`, `python -m paperagents download`, `python -m paperagents load` and `python -m paperagents serve`. The README lists the full installation. `python -m paperagents selftest` checks the graph, paper name matching, the Cypher safety rules and the agent wiring without the LLM.

![Figure 3. A recorded answer replayed in the interface: cited answer, verification result and trace panel.](figures/interface.png){width=15cm}

## 5. Example interactions

These are outputs of the system recorded on 24 December, shortened with "…". The first four turns form one conversation.

> **User:** I want to explore research papers about named entity recognition\
> **System:** I found 8 papers in the collection that match named entity recognition. The most relevant ones: 1. Evaluating Pretrained Transformer-based Models on the Task of Fine-Grained Named Entity Recognition (COLING 2020) … 2. Neural Architectures for Named Entity Recognition (NAACL 2016) …

> **User:** Show me the details of the first paper\
> **System:** … The paper focuses on evaluating transformer-based models like BERT, RoBERTa, and XLNet against non-transformer-based models such as CRF and BiLSTM-CNN-CRF for the task of fine-grained named entity recognition (FG-NER) [E1]. … The study finds that transformer-based models generally outperform non-transformer-based models in most domains based on F1 scores [E1][E4]. … *(7 of 7 sentences supported)*

> **User:** Which papers does this paper cite?\
> **System:** [It] lists 25 references; 4 of them are in this collection: Contextual String Embeddings for Sequence Labeling (2018), End-to-end Sequence Labeling via Bi-directional LSTM-CNNs-CRF (2016), Introduction to the CoNLL-2003 Shared Task (2003), BERT (2019). …

> **User:** Which papers in this collection cite that paper?\
> **System:** No paper in the collection cites [it]; only 8 of the other papers were published after it. It is linked to the collection through the papers it cites. … BERT is also cited by GPT-NER, AdaBioBERT, Nested NER with LLMs, Intent and Entity Extraction, Span-level Graphs and 11 more. …

> **User:** How do BERT and LUKE differ in how they represent entities?\
> **System:** … BERT uses a standard transformer architecture with no explicit entity-aware mechanisms, relying on contextualized word representations [E6], while LUKE introduces entity-aware self-attention to explicitly model entities during representation [E2]. … *(3 of 3 sentences supported)*

## 6. Evaluation

We ran 20 questions with known answers: 17 lookup or comparison questions and 3 citation questions. The first run on 8 December showed four weak questions. We then corrected paper name matching and search inside one paper, added title matching, and made "Which paper …" questions search the whole collection. The second run on 24 December uses the final system.

| Measure | 8 December | 24 December |
|------------------------------|----------|----------|
| Correct papers retrieved as evidence (average share) | 79% | 100% |
| Questions with at least one correct paper cited | 14 of 17 | 17 of 17 |
| Answer sentences that carry a citation | 90% | 91% |
| Final sentences supported according to the Verifier | 100% | 100% |
| Citation questions, precision and recall against the graph | 100% and 100% | 100% and 100% |
| Time per question, median and slowest | 6.8 s and 15.6 s | 38.8 s and 67.3 s |

The times are not comparable: the first run used an RTX 3060 Ti, the second an Apple M3 Pro laptop. The other values need care too. We used the same 20 questions to find and correct the errors, so 100% shows that these errors are gone, not that every new question will succeed. The Verifier belongs to the system itself, so its 100% means consistent with the retrieved evidence, not proven true. The citation score compares answers with our own graph, so it does not measure errors made while parsing the reference lists.

## 7. Limitations

- **Concept extraction.** 49 of the 431 chunks have no extracted concept, and spelling variants such as "ACE 2005" and "ACE2005" remain separate nodes. Dataset counts from the graph are therefore approximate.
- **Merged results.** Results with the same name are merged across papers, so a value can appear under the wrong paper. This affects 7 result nodes. For example, a sentence of the Flair paper about "state-of-the-art results" also appears in the comparison table for LUKE.
- **Verification.** The Verifier accepts a sentence when the evidence seems to support it, so some errors pass. In the recorded details answer above, a sentence that we left out says that the paper uses GLUE, RACE and SQuAD. The paper only mentions them as background; its experiments use EWNERTC.
- **Mixed questions.** A question that combines two tasks is answered for its main intent only.
