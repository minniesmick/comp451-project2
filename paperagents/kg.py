"""Knowledge graph: schema, automatic construction with Neo4j GraphRAG, export and import.

Layers of the graph
  1. Paper nodes from papers.json (title, authors, venue, year, group)
  2. Citation layer from the reference lists: (Paper)-[:HAS_REFERENCE]->(Reference), (Reference)-[:IS_PAPER]->(Paper),
     and the shortcut (Paper)-[:CITES]->(Paper) for citations inside the collection
  3. Text layer built by neo4j_graphrag SimpleKGPipeline: Document, Chunk (with embedding) and the entities below,
     (Paper)-[:HAS_CHUNK]->(Chunk), (Paper)-[:MENTIONS]->(entity)
"""
from __future__ import annotations

import asyncio
import json
import re
from typing import Any

from neo4j_graphrag.embeddings.base import Embedder
from neo4j_graphrag.experimental.components.text_splitters.fixed_size_splitter import FixedSizeSplitter
from neo4j_graphrag.experimental.pipeline.kg_builder import SimpleKGPipeline
from neo4j_graphrag.indexes import create_fulltext_index, create_vector_index
from neo4j_graphrag.llm import LLMInterface
from neo4j_graphrag.llm.types import LLMResponse

from . import citations, config, db, llm, papers

ENTITIES = [
    {"label": "ResearchMethod", "description": "A technique, algorithm, training strategy or design idea (for example CRF decoding, pre-training, span classification).", "properties": [{"name": "name", "type": "STRING"}, {"name": "description", "type": "STRING"}]},
    {"label": "ModelArchitecture", "description": "A named neural model or system (for example BERT, BiLSTM-CRF, LUKE).", "properties": [{"name": "name", "type": "STRING"}, {"name": "description", "type": "STRING"}]},
    {"label": "Dataset", "description": "A named corpus or benchmark (for example CoNLL-2003, GENIA, ACE 2005).", "properties": [{"name": "name", "type": "STRING"}, {"name": "description", "type": "STRING"}]},
    {"label": "ResearchTask", "description": "A task the work addresses (for example named entity recognition, nested NER, biomedical NER).", "properties": [{"name": "name", "type": "STRING"}]},
    {"label": "EvaluationMetric", "description": "A measure used to judge results (for example F1, precision, recall).", "properties": [{"name": "name", "type": "STRING"}]},
    {"label": "ExperimentalResult", "description": "A reported result: a score of a model on a dataset under a metric.", "properties": [{"name": "name", "type": "STRING"}, {"name": "value", "type": "STRING"}, {"name": "description", "type": "STRING"}]},
    {"label": "ResearchLimitation", "description": "A weakness, failure case or open problem stated by the authors.", "properties": [{"name": "name", "type": "STRING"}, {"name": "description", "type": "STRING"}]},
]
RELATIONS = [
    {"label": "BASED_ON", "description": "A model or method builds on another one."},
    {"label": "EVALUATED_ON", "description": "A model or method is evaluated on a dataset."},
    {"label": "APPLIED_TO", "description": "A model or method addresses a task."},
    {"label": "OUTPERFORMS", "description": "A model or method scores higher than another one."},
    {"label": "MEASURED_BY", "description": "A result is expressed in a metric."},
    {"label": "ACHIEVED_BY", "description": "A result is obtained by a model or method."},
    {"label": "ON_DATASET", "description": "A result is obtained on a dataset."},
    {"label": "HAS_LIMITATION", "description": "A model or method has a stated limitation."},
]
# The LLM sometimes copies the example names of the descriptions above into its answer for a text that never mentions them.
# These patterns cover the spellings the papers use; prune_copied_examples() removes a link when none of them is in the paper.
EXAMPLE_SPELLINGS = {
    "Dataset": {"CoNLL-2003": r"conll\W{0,3}(20)?03", "GENIA": r"genia", "ACE 2005": r"\bace\W{0,3}(20)?05"},
    "ModelArchitecture": {"BERT": r"bert", "BiLSTM-CRF": r"lstm\W{0,3}(\w+\W{1,3}){0,2}crf", "LUKE": r"\bluke\b"},
}
_MM = ["ResearchMethod", "ModelArchitecture"]
POTENTIAL_SCHEMA = (
    [(a, "BASED_ON", b) for a in _MM for b in _MM]
    + [(a, "EVALUATED_ON", "Dataset") for a in _MM]
    + [(a, "APPLIED_TO", "ResearchTask") for a in _MM]
    + [(a, "OUTPERFORMS", b) for a in _MM for b in _MM]
    + [("ExperimentalResult", "MEASURED_BY", "EvaluationMetric"), ("ExperimentalResult", "ON_DATASET", "Dataset")]
    + [("ExperimentalResult", "ACHIEVED_BY", a) for a in _MM]
    + [(a, "HAS_LIMITATION", "ResearchLimitation") for a in _MM]
)


class LocalLLM(LLMInterface):
    """Ollama chat model without the thinking phase, used by the graph builder."""

    def __init__(self) -> None:
        super().__init__(model_name=config.LLM_MODEL)

    def invoke(self, input: str, message_history=None, system_instruction=None) -> LLMResponse:  # noqa: A002
        text = llm.chat(system_instruction or "You extract structured data and answer in JSON only.", input, json_mode=True, temperature=0.0, max_tokens=1500)
        return LLMResponse(content=text)

    async def ainvoke(self, input: str, message_history=None, system_instruction=None) -> LLMResponse:  # noqa: A002
        return await asyncio.to_thread(self.invoke, input, message_history, system_instruction)


class LocalEmbedder(Embedder):
    def embed_query(self, text: str) -> list[float]:
        return llm.embed([text])[0]

    @property
    def embedding_model_name(self) -> str:
        return config.EMBED_MODEL


def ensure_indexes() -> None:
    create_vector_index(db.driver(), config.VECTOR_INDEX, label="Chunk", embedding_property="embedding",
                        dimensions=config.EMBED_DIM, similarity_fn="cosine")
    create_fulltext_index(db.driver(), config.FULLTEXT_INDEX, label="Chunk", node_properties=["text"])
    db.run("CREATE CONSTRAINT paper_id IF NOT EXISTS FOR (p:Paper) REQUIRE p.id IS UNIQUE")
    db.run("CREATE CONSTRAINT reference_id IF NOT EXISTS FOR (r:Reference) REQUIRE r.id IS UNIQUE")


def write_paper_and_citation_layers(all_papers: list[dict]) -> None:
    db.run(
        "UNWIND $rows AS r MERGE (p:Paper {id: r.id}) "
        "SET p.title = r.title, p.short = r.short, p.authors = r.authors, p.venue = r.venue, p.year = r.year, p.group = r.group, p.url = r.url",
        rows=all_papers,
    )
    found = citations.extract(all_papers)
    db.run("MATCH (x:Reference) DETACH DELETE x")          # start clean, so entries of an earlier parse do not stay behind
    db.run("MATCH (:Paper)-[c:CITES]->(:Paper) DELETE c")
    rows = [
        {"id": f"{pid}-{i}", "paper": pid, "raw": e["raw"], "title": e["title"], "year": e["year"], "cites": e["cites"]}
        for pid, entries in found["entries"].items() for i, e in enumerate(entries)
    ]
    db.run(
        "UNWIND $rows AS r MATCH (p:Paper {id: r.paper}) "
        "MERGE (x:Reference {id: r.id}) SET x.raw = r.raw, x.title = r.title, x.year = r.year "
        "MERGE (p)-[:HAS_REFERENCE]->(x) "
        "WITH r, x WHERE r.cites IS NOT NULL MATCH (q:Paper {id: r.cites}) MERGE (x)-[:IS_PAPER]->(q)",
        rows=rows,
    )
    db.run(
        "UNWIND $edges AS e MATCH (a:Paper {id: e[0]}), (b:Paper {id: e[1]}) MERGE (a)-[:CITES]->(b)",
        edges=[list(e) for e in found["edges"]],
    )
    print(f"citation layer: {len(rows)} references, {len(found['edges'])} citations inside the collection")


def _body(paper: dict) -> str:
    full = papers.text_path(paper).read_text(encoding="utf-8")
    body, _ = papers.split_references(full)
    return re.sub(r"\f", "\n\n", body)


def build(only: list[int] | None = None) -> None:
    """Build everything. Safe to stop and start again: finished papers are skipped."""
    db.wait_until_ready()
    all_papers = papers.load()
    ensure_indexes()
    write_paper_and_citation_layers(all_papers)

    pipeline = SimpleKGPipeline(
        llm=LocalLLM(), driver=db.driver(), embedder=LocalEmbedder(),
        entities=ENTITIES, relations=RELATIONS, potential_schema=POTENTIAL_SCHEMA,
        from_pdf=False, on_error="IGNORE", perform_entity_resolution=True,
        text_splitter=FixedSizeSplitter(chunk_size=config.CHUNK_SIZE, chunk_overlap=config.CHUNK_OVERLAP),
    )
    for paper in all_papers:
        if only and paper["id"] not in only:
            continue
        if db.run("MATCH (p:Paper {id: $id}) RETURN coalesce(p.built, false) AS built", id=paper["id"])[0]["built"]:
            print(f"skip  {paper['id']:02d} {paper['short']} (already built)")
            continue
        print(f"build {paper['id']:02d} {paper['short']} ...", flush=True)
        asyncio.run(pipeline.run_async(text=_body(paper), document_metadata={"paper_id": str(paper["id"])}))
        link_document(paper["id"])
    prune_copied_examples()
    print(summary())


def link_document(paper_id: int) -> None:
    """Attach the chunks written by the pipeline to their Paper and derive (Paper)-[:MENTIONS]->(entity)."""
    db.run(
        "MATCH (d:Document) WHERE d.paper_id = toString($id) AND NOT (d)<-[:HAS_DOCUMENT]-(:Paper) "
        "MATCH (p:Paper {id: $id}) MERGE (p)-[:HAS_DOCUMENT]->(d) "
        "WITH p, d MATCH (d)<-[:FROM_DOCUMENT]-(c:Chunk) SET c.paper_id = $id MERGE (p)-[:HAS_CHUNK]->(c) "
        "WITH DISTINCT p MATCH (p)-[:HAS_CHUNK]->(:Chunk)<-[:FROM_CHUNK]-(e) MERGE (p)-[:MENTIONS]->(e)",
        id=paper_id,
    )
    db.run("MATCH (p:Paper {id: $id}) SET p.built = true", id=paper_id)


def refresh() -> None:
    """Repeat the steps that need no LLM on an existing graph: the citation layer and the check of copied example names."""
    db.wait_until_ready()
    write_paper_and_citation_layers(papers.load())
    prune_copied_examples()
    print(summary())


def _plain(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", name.lower())


def prune_copied_examples() -> int:
    """Remove links between a paper and an example name of the schema that its text does not contain. Returns the number of links."""
    texts = {}
    for paper in papers.load():          # the paper's own words, appendix included; a name in the reference list is no evidence of use
        full = papers.text_path(paper).read_text(encoding="utf-8")
        body, references = papers.split_references(full)
        texts[paper["id"]] = body + "\n" + full[len(body) + len(references):]
    removed = 0
    for label, spellings in EXAMPLE_SPELLINGS.items():
        patterns = {_plain(name): re.compile(pattern, re.I) for name, pattern in spellings.items()}
        for row in db.run(f"MATCH (p:Paper)-[:MENTIONS]->(e:{label}) WHERE e.name IS NOT NULL RETURN p.id AS paper, elementId(e) AS entity, e.name AS name"):
            pattern = patterns.get(_plain(row["name"]))
            if pattern is None or pattern.search(texts[row["paper"]]):
                continue
            # the relations extracted together with the name go too, unless another chunk also holds both ends
            db.run(
                "MATCH (p:Paper {id: $paper})-[m:MENTIONS]->(e) WHERE elementId(e) = $entity DELETE m "
                "WITH p, e MATCH (p)-[:HAS_CHUNK]->(c:Chunk)<-[f:FROM_CHUNK]-(e) WITH e, collect(c) AS chunks, collect(f) AS links "
                "FOREACH (f IN links | DELETE f) "
                "WITH e, chunks UNWIND chunks AS c MATCH (c)<-[:FROM_CHUNK]-(x)-[r]-(e) WHERE x <> e "
                "AND NOT EXISTS { MATCH (x)-[:FROM_CHUNK]->(:Chunk)<-[:FROM_CHUNK]-(e) } WITH DISTINCT r DELETE r",
                paper=row["paper"], entity=row["entity"])
            removed += 1
            print(f"  removed {label} {row['name']} from paper {row['paper']} (not in its text)")
    db.run("MATCH (e:__Entity__) WHERE NOT (e)-[:FROM_CHUNK]->() DETACH DELETE e")
    return removed


def summary() -> str:
    rows = db.run("MATCH (n) UNWIND labels(n) AS l RETURN l AS label, count(*) AS n ORDER BY n DESC")
    rels = db.run("MATCH ()-[r]->() RETURN type(r) AS type, count(*) AS n ORDER BY n DESC")
    return "nodes: " + ", ".join(f"{r['label']}={r['n']}" for r in rows) + "\nrelationships: " + ", ".join(f"{r['type']}={r['n']}" for r in rels)


# ---------------------------------------------------------------- export / import (no LLM needed to restore)

def export_graph() -> None:
    config.EXPORT_DIR.mkdir(exist_ok=True)
    target = config.EXPORT_DIR / "graph.jsonl"
    nodes = db.run("MATCH (n) RETURN elementId(n) AS id, labels(n) AS labels, properties(n) AS props")
    rels = db.run("MATCH (a)-[r]->(b) RETURN elementId(a) AS s, elementId(b) AS t, type(r) AS type, properties(r) AS props")
    index = {n["id"]: i for i, n in enumerate(nodes)}
    with target.open("w", encoding="utf-8") as f:
        for n in nodes:
            f.write(json.dumps({"k": "n", "i": index[n["id"]], "labels": n["labels"], "props": n["props"]}, ensure_ascii=False) + "\n")
        for r in rels:
            f.write(json.dumps({"k": "r", "s": index[r["s"]], "t": index[r["t"]], "type": r["type"], "props": r["props"]}, ensure_ascii=False) + "\n")
    print(f"wrote {target.name}: {len(nodes)} nodes, {len(rels)} relationships ({target.stat().st_size // 1024} KB)")


def load_graph(batch: int = 500) -> None:
    source = config.EXPORT_DIR / "graph.jsonl"
    db.wait_until_ready()
    if db.run("MATCH (n) RETURN count(n) AS n")[0]["n"]:
        raise SystemExit("Neo4j is not empty. Run: docker compose down -v (and delete data/neo4j) first.")
    nodes: dict[tuple, list] = {}
    rels: dict[str, list] = {}
    for line in source.read_text(encoding="utf-8").splitlines():
        row = json.loads(line)
        if row["k"] == "n":
            nodes.setdefault(tuple(row["labels"]), []).append({"i": row["i"], "props": row["props"]})
        else:
            rels.setdefault(row["type"], []).append({"s": row["s"], "t": row["t"], "props": row["props"]})
    db.run("CREATE INDEX tmp_i IF NOT EXISTS FOR (n:_Tmp) ON (n._i)")
    for labels, rows in nodes.items():
        label_expr = ":".join(f"`{label}`" for label in (*labels, "_Tmp"))
        for start in range(0, len(rows), batch):
            db.run(f"UNWIND $rows AS r CREATE (n:{label_expr}) SET n = r.props, n._i = r.i", rows=rows[start:start + batch])
    for rel_type, rows in rels.items():
        for start in range(0, len(rows), batch):
            db.run(f"UNWIND $rows AS r MATCH (a:_Tmp {{_i: r.s}}), (b:_Tmp {{_i: r.t}}) CREATE (a)-[x:`{rel_type}`]->(b) SET x = r.props", rows=rows[start:start + batch])
    db.run("MATCH (n:_Tmp) REMOVE n:_Tmp, n._i")
    db.run("DROP INDEX tmp_i IF EXISTS")
    ensure_indexes()
    print("loaded.\n" + summary())
