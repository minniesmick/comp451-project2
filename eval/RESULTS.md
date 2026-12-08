# Evaluation

Model `qwen3:8b`, embeddings `nomic-embed-text`, 20 questions (`eval/questions.json`).

| Measure | Result |
|---|---|
| Questions | 20 (17 lookup and comparison, 3 citation-graph) |
| Gold paper retrieved as evidence | 79% |
| At least one gold paper cited in the answer | 14/17 |
| Share of gold papers cited | 79% |
| Answer sentences carrying a citation | 90% |
| Sentences the verifier supports | 100% |
| Citation questions: precision / recall against the graph | 100% / 100% |
| Latency, median / slowest | 6.8 s / 15.6 s |

## Per question

| # | Question | Intent | Retrieved | Cited | Verified | s |
|---|---|---|---|---|---|---|
| 1 | Which paper introduced the CoNLL-2003 shared task for language-independent named entity recognition? | details | 100% | 100% | 100% | 6.9 |
| 2 | Which paper proposes entity-aware self-attention for contextualized entity representations? | qa | 100% | 100% | 100% | 6.8 |
| 3 | Which paper reformulates named entity recognition as a machine reading comprehension problem? | qa | 100% | 100% | 100% | 9.5 |
| 4 | Which paper treats named entity recognition as dependency parsing? | qa | 100% | 100% | 100% | 7.2 |
| 5 | Which papers use large language models for named entity recognition? | compare | 0% | 0% | 100% | 6.8 |
| 6 | Which paper introduces contextual string embeddings for sequence labeling? | qa | 100% | 100% | 100% | 6.2 |
| 7 | Which paper proposes pooled contextualized embeddings? | qa | 100% | 100% | 100% | 7.8 |
| 8 | Which papers build a layered model for nested named entity recognition? | qa | 100% | 100% | 100% | 9.1 |
| 9 | Which paper uses a two-stage locate and label approach for nested entities? | qa | 100% | 100% | 100% | 6.1 |
| 10 | Which paper uses span-level graphs for nested named entity recognition? | qa | 100% | 100% | 100% | 7.4 |
| 11 | Which paper pretrains a language model on scientific text? | qa | 0% | 0% | 100% | 7.5 |
| 12 | Which paper pretrains language models with document links? | qa | 100% | 100% | 100% | 5.2 |
| 13 | Which paper evaluates BERT, RoBERTa and XLNet on fine-grained entity recognition? | qa | 0% | 0% | 100% | 6.1 |
| 14 | Which papers combine bidirectional LSTM, CNN and CRF for sequence labeling? | qa | 50% | 50% | 100% | 15.6 |
| 15 | Which paper studies intent detection and entity extraction for biomedical literature? | qa | 100% | 100% | 100% | 10.3 |
| 16 | How do Pyramid and Locate and Label differ in handling nested entities? | compare | 100% | 100% | 100% | 8.2 |
| 17 | How do BERT and LUKE differ in how they represent entities? | compare | 100% | 100% | 100% | 6.7 |
| 18 | Which papers in this collection cite the BERT paper? | cited_by | P 100% | R 100% | n/a | 0.8 |
| 19 | Which papers of this collection does the LUKE paper cite? | references | P 100% | R 100% | n/a | 0.9 |
| 20 | Which papers in this collection cite Deep Contextualized Word Representations? | cited_by | P 100% | R 100% | n/a | 0.8 |
