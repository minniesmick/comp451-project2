# Evaluation

Model `qwen3:8b`, embeddings `nomic-embed-text`, 20 questions (`eval/questions.json`).

| Measure | Result |
|---|---|
| Questions | 20 (17 lookup and comparison, 3 citation-graph) |
| Gold paper retrieved as evidence | 100% |
| At least one gold paper cited in the answer | 17/17 |
| Share of gold papers cited | 100% |
| Answer sentences carrying a citation | 91% |
| Sentences the verifier supports | 100% |
| Citation questions: precision / recall against the graph | 100% / 100% |
| Latency, median / slowest | 38.8 s / 67.3 s |

## Per question

| # | Question | Intent | Retrieved | Cited | Verified | s |
|---|---|---|---|---|---|---|
| 1 | Which paper introduced the CoNLL-2003 shared task for language-independent named entity recognition? | details | 100% | 100% | 100% | 39.1 |
| 2 | Which paper proposes entity-aware self-attention for contextualized entity representations? | qa | 100% | 100% | 100% | 35.6 |
| 3 | Which paper reformulates named entity recognition as a machine reading comprehension problem? | qa | 100% | 100% | 100% | 44.7 |
| 4 | Which paper treats named entity recognition as dependency parsing? | qa | 100% | 100% | 100% | 58.7 |
| 5 | Which papers use large language models for named entity recognition? | qa | 100% | 100% | 100% | 43.2 |
| 6 | Which paper introduces contextual string embeddings for sequence labeling? | qa | 100% | 100% | 100% | 47.0 |
| 7 | Which paper proposes pooled contextualized embeddings? | qa | 100% | 100% | 100% | 54.3 |
| 8 | Which papers build a layered model for nested named entity recognition? | qa | 100% | 100% | 100% | 38.5 |
| 9 | Which paper uses a two-stage locate and label approach for nested entities? | qa | 100% | 100% | 100% | 28.0 |
| 10 | Which paper uses span-level graphs for nested named entity recognition? | qa | 100% | 100% | 100% | 36.7 |
| 11 | Which paper pretrains a language model on scientific text? | qa | 100% | 100% | 100% | 31.3 |
| 12 | Which paper pretrains language models with document links? | qa | 100% | 100% | 100% | 60.0 |
| 13 | Which paper evaluates BERT, RoBERTa and XLNet on fine-grained entity recognition? | qa | 100% | 100% | 100% | 67.3 |
| 14 | Which papers combine bidirectional LSTM, CNN and CRF for sequence labeling? | qa | 100% | 100% | 100% | 55.0 |
| 15 | Which paper studies intent detection and entity extraction for biomedical literature? | qa | 100% | 100% | 100% | 59.6 |
| 16 | How do Pyramid and Locate and Label differ in handling nested entities? | compare | 100% | 100% | 100% | 29.3 |
| 17 | How do BERT and LUKE differ in how they represent entities? | compare | 100% | 100% | 100% | 32.0 |
| 18 | Which papers in this collection cite the BERT paper? | cited_by | P 100% | R 100% | n/a | 2.2 |
| 19 | Which papers of this collection does the LUKE paper cite? | references | P 100% | R 100% | n/a | 2.3 |
| 20 | Which papers in this collection cite Deep Contextualized Word Representations? | cited_by | P 100% | R 100% | n/a | 2.4 |
