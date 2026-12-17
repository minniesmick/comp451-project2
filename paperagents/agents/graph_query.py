"""Agent 5: graph query (text to Cypher). Answers counting and structural questions straight from the knowledge graph.

The planner sends questions such as "which datasets are used by the most papers" or "which papers mention both BERT and GENIA"
here. The LLM writes one read-only Cypher query against the graph schema; the query is checked, run in a read transaction with
a time limit, and repaired once from the database's error message. The rows become graph evidence for the answer.
"""
from __future__ import annotations

import re
import time

from neo4j import READ_ACCESS, unit_of_work

from .. import db, llm
from .state import State

SCHEMA = """Nodes and properties:
(:Paper {id, short, title, authors, venue, year, group})   group is "General NER and CoNLL-2003", "Nested NER" or "Biomedical NER"
(:Reference {title, year, raw})
(:Chunk {text, paper_id, index})
(:ModelArchitecture {name, description}) (:ResearchMethod {name, description}) (:Dataset {name}) (:ResearchTask {name})
(:EvaluationMetric {name}) (:ExperimentalResult {name, value}) (:ResearchLimitation {name, description})
Relationships:
(:Paper)-[:CITES]->(:Paper)                          citation inside the 25-paper collection
(:Paper)-[:HAS_REFERENCE]->(:Reference)-[:IS_PAPER]->(:Paper)
(:Paper)-[:MENTIONS]->(entity)                       entity is any of the concept labels above
(:Paper)-[:HAS_CHUNK]->(:Chunk)<-[:FROM_CHUNK]-(entity)
(model or method)-[:BASED_ON|OUTPERFORMS]->(model or method)
(model or method)-[:EVALUATED_ON]->(:Dataset)   (model or method)-[:APPLIED_TO]->(:ResearchTask)
(model or method)-[:HAS_LIMITATION]->(:ResearchLimitation)
(:ExperimentalResult)-[:ACHIEVED_BY]->(model or method)  (:ExperimentalResult)-[:ON_DATASET]->(:Dataset)
(:ExperimentalResult)-[:MEASURED_BY]->(:EvaluationMetric)"""

EXAMPLES = """Question: Which datasets are used by the most papers?
Cypher: MATCH (p:Paper)-[:MENTIONS]->(d:Dataset) RETURN d.name AS dataset, count(DISTINCT p) AS papers, collect(DISTINCT p.short) AS paper_names ORDER BY papers DESC LIMIT 10

Question: Which papers mention both BERT and the GENIA corpus?
Cypher: MATCH (p:Paper)-[:MENTIONS]->(m:ModelArchitecture), (p)-[:MENTIONS]->(d:Dataset) WHERE toLower(m.name) = 'bert' AND toLower(replace(d.name, ' ', '')) CONTAINS 'genia' RETURN DISTINCT p.id AS paper_id, p.short AS paper, p.year AS year ORDER BY year LIMIT 25

Question: How many papers of each research group cite the BERT paper?
Cypher: MATCH (a:Paper)-[:CITES]->(b:Paper {short: 'BERT'}) RETURN a.group AS group, count(a) AS papers, collect(a.short) AS paper_names ORDER BY papers DESC

Question: Which nested NER papers report results on ACE 2005?
Cypher: MATCH (p:Paper {group: 'Nested NER'})-[:HAS_CHUNK]->(:Chunk)<-[:FROM_CHUNK]-(r:ExperimentalResult)-[:ON_DATASET]->(d:Dataset) WHERE toLower(replace(d.name, ' ', '')) CONTAINS 'ace2005' RETURN p.id AS paper_id, p.short AS paper, collect(DISTINCT r.name + ' ' + coalesce(r.value, ''))[..5] AS results LIMIT 25"""

SYSTEM = (
    "You are the graph query agent of a research paper assistant. Write ONE read-only Neo4j Cypher query that answers the question "
    "from this knowledge graph of 25 named entity recognition papers.\n\n" + SCHEMA + "\n\nRules: only MATCH, OPTIONAL MATCH, WITH, WHERE, "
    "UNWIND, RETURN, ORDER BY and LIMIT; never write, merge, delete or call procedures. Match entity names case-insensitively, "
    "ignoring spaces: toLower(replace(x.name, ' ', '')) CONTAINS 'conll2003'. Entity names vary (\"ACE 2005\", \"ACE2005\"), so prefer "
    "CONTAINS over equality. Return readable columns with aliases, including p.id AS paper_id and p.short AS paper when papers are "
    "returned. Always end with LIMIT 25 or less.\n\nExamples:\n" + EXAMPLES + "\n\n"
    'Answer with JSON only: {"cypher": "..."}'
)

_WRITES = re.compile(r"\b(CREATE|MERGE|DELETE|DETACH|SET|REMOVE|DROP|LOAD\s+CSV|FOREACH|CALL|ALTER|GRANT|DENY|REVOKE|USE)\b", re.I)


def check(cypher: str) -> str:
    """The query as it will run, or ValueError when it is not a single read-only query."""
    text = " ".join(cypher.strip().rstrip(";").split())
    if not text or ";" in text:
        raise ValueError("expected exactly one query")
    if _WRITES.search(re.sub(r"'[^']*'|\"[^\"]*\"", "''", text)):        # keywords inside string literals are fine
        raise ValueError("only read clauses are allowed (no CREATE, MERGE, SET, DELETE, CALL ...)")
    if not re.match(r"(?i)(OPTIONAL\s+)?MATCH\b|WITH\b|UNWIND\b", text) or not re.search(r"(?i)\bRETURN\b", text):
        raise ValueError("the query must start with MATCH and contain RETURN")
    limit = re.search(r"(?i)\bLIMIT\s+(\d+)\s*$", text)
    if not limit:
        text += " LIMIT 25"
    elif int(limit.group(1)) > 25:
        text = text[: limit.start()] + "LIMIT 25"
    return text


def execute(cypher: str, timeout: float = 5.0) -> list[dict]:
    """Run a checked query in a read-only transaction with a time limit."""
    started = time.perf_counter()

    @unit_of_work(timeout=timeout)
    def read(tx):
        return [record.data() for record in tx.run(cypher)]

    with db.driver().session(default_access_mode=READ_ACCESS) as session:
        rows = session.execute_read(read)
    db.note("cypher", query=cypher[:600], rows=len(rows), ms=round((time.perf_counter() - started) * 1000), generated=True)
    return rows


def run(state: State) -> dict:
    started = time.time()
    question, attempts, error = state["question"], [], ""
    rows: list[dict] = []
    cypher = ""
    for _ in range(2):                                  # one repair round with the database's error message
        prompt = f"Question: {question}"
        if error:
            prompt += f"\n\nYour previous query:\n{cypher}\nfailed with: {error}\nWrite a corrected query."
        draft = llm.chat_json(SYSTEM, prompt).get("cypher") or ""
        try:
            cypher = check(draft if isinstance(draft, str) else "")
            rows = execute(cypher)
            error = ""
            attempts.append({"cypher": cypher, "rows": len(rows)})
            break
        except Exception as problem:  # noqa: BLE001 - a bad query is reported back to the model once, then given up
            error = f"{type(problem).__name__}: {str(problem)[:300]}"
            cypher = cypher or str(draft)
            attempts.append({"cypher": cypher, "error": error})
    result = {"cypher": cypher if not error else "", "rows": rows[:25], "attempts": attempts, "error": error}
    note = f"{len(rows)} row(s) from generated Cypher" if not error else "query failed, falling back to search"
    if len(attempts) > 1 and not error:
        note += " (repaired once)"
    return {"graph_query": result,
            "trace": [*(state.get("trace") or []), {"agent": "graph_query", "note": note, "seconds": round(time.time() - started, 1)}]}
