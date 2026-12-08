"""Graph and text retrieval tools shared by the agents. Every function returns plain dicts."""
from __future__ import annotations

import re

from rapidfuzz import fuzz

from .. import config, db, llm

ENTITY_LABELS = ["ModelArchitecture", "ResearchMethod", "Dataset", "ResearchTask", "EvaluationMetric", "ExperimentalResult", "ResearchLimitation"]
_LUCENE = re.compile(r'([+\-&|!(){}\[\]^"~*?:\\/])')
ORDINALS = {"first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7, "eighth": 8, "ninth": 9, "tenth": 10,
            "1st": 1, "2nd": 2, "3rd": 3, "4th": 4, "5th": 5, "last": -1}


def all_papers() -> list[dict]:
    return db.run("MATCH (p:Paper) RETURN p.id AS id, p.title AS title, p.short AS short, p.authors AS authors, p.venue AS venue, p.year AS year, p.group AS group ORDER BY p.id")


def paper(paper_id: int) -> dict | None:
    rows = db.run("MATCH (p:Paper {id: $id}) RETURN p.id AS id, p.title AS title, p.short AS short, p.authors AS authors, p.venue AS venue, p.year AS year, p.group AS group, p.url AS url", id=paper_id)
    return rows[0] if rows else None


def resolve_paper(text: str, last_list: list[int] | None = None, focus: int | None = None, fuzzy: bool = True) -> int | None:
    """Find which paper a phrase means: 'the first paper', 'this paper', or a title or short name.

    Fuzzy title matching only answers when exactly one paper fits; a topic phrase that fits many titles resolves to nothing.
    """
    lowered = text.lower()
    if last_list:
        for word, number in ORDINALS.items():
            if re.search(r"\b" + re.escape(word) + r"\b", lowered):
                index = number - 1 if number > 0 else len(last_list) - 1
                if 0 <= index < len(last_list):
                    return last_list[index]
    if focus and re.search(r"\b(this|that|the same|the) (paper|work|study|article)\b|^(it|this|that)$", lowered.strip(" .?")):
        return focus
    if not fuzzy:
        return None
    scored = []
    for p in all_papers():
        score = max(fuzz.partial_ratio(lowered, p["title"].lower()) if len(lowered) >= 6 else 0,
                    100 if len(p["short"]) > 3 and p["short"].lower() in lowered else 0)
        scored.append((score, p["id"]))
    scored.sort(reverse=True)
    if scored and scored[0][0] >= 90 and (len(scored) == 1 or scored[1][0] < 90):
        return scored[0][1]
    return None


def _lucene(query: str) -> str:
    words = [w for w in _LUCENE.sub(" ", query).split() if len(w) > 2]
    return " OR ".join(words) if words else "paper"


def chunk_search(query: str, k: int = 8, paper_ids: list[int] | None = None) -> list[dict]:
    """Hybrid search over chunks: vector similarity and full text, fused with reciprocal rank fusion."""
    vector = llm.embed([query])[0]
    flt = "WHERE $ids IS NULL OR node.paper_id IN $ids"
    semantic = db.run(
        f"CALL db.index.vector.queryNodes($index, $n, $vec) YIELD node, score {flt} "
        "RETURN elementId(node) AS key, node.text AS text, node.paper_id AS paper_id, node.index AS idx, score",
        index=config.VECTOR_INDEX, n=k * 4, vec=vector, ids=paper_ids)
    lexical = db.run(
        f"CALL db.index.fulltext.queryNodes($index, $q, {{limit: $n}}) YIELD node, score {flt} "
        "RETURN elementId(node) AS key, node.text AS text, node.paper_id AS paper_id, node.index AS idx, score",
        index=config.FULLTEXT_INDEX, q=_lucene(query), n=k * 4, ids=paper_ids)
    fused: dict[str, dict] = {}
    for ranking in (semantic, lexical):
        for rank, row in enumerate(ranking):
            entry = fused.setdefault(row["key"], {**row, "rrf": 0.0})
            entry["rrf"] += 1.0 / (60 + rank)
    hits = sorted(fused.values(), key=lambda r: -r["rrf"])[:k]
    for hit in hits:
        hit["id"] = hit.pop("key")
    return hits


def rank_papers(query: str, limit: int = 10) -> list[dict]:
    """Papers most relevant to a topic: chunk evidence summed per paper, plus a title match bonus."""
    scores: dict[int, float] = {}
    for hit in chunk_search(query, k=30):
        scores[hit["paper_id"]] = scores.get(hit["paper_id"], 0.0) + hit["rrf"]
    for p in all_papers():
        title_match = fuzz.token_set_ratio(query.lower(), p["title"].lower()) / 100.0
        if title_match > 0.6:
            scores[p["id"]] = scores.get(p["id"], 0.0) + 0.03 * title_match
    ranked = sorted(scores.items(), key=lambda kv: -kv[1])[:limit]
    return [{**paper(pid), "score": round(score, 4)} for pid, score in ranked]


def opening_chunks(paper_id: int, n: int = 2) -> list[dict]:
    return db.run(
        "MATCH (:Paper {id: $id})-[:HAS_CHUNK]->(c:Chunk) RETURN elementId(c) AS id, c.text AS text, c.paper_id AS paper_id, c.index AS idx ORDER BY c.index LIMIT $n",
        id=paper_id, n=n)


def entities_of(paper_id: int, per_label: int = 6) -> dict[str, list[dict]]:
    """Most frequently mentioned entities of the paper, grouped by label."""
    rows = db.run(
        "MATCH (:Paper {id: $id})-[:HAS_CHUNK]->(c:Chunk)<-[:FROM_CHUNK]-(e) "
        "WHERE any(l IN labels(e) WHERE l IN $labels) "
        "WITH e, [l IN labels(e) WHERE l IN $labels][0] AS label, count(DISTINCT c) AS mentions "
        "RETURN label, e.name AS name, e.value AS value, e.description AS description, mentions ORDER BY mentions DESC",
        id=paper_id, labels=ENTITY_LABELS)
    grouped: dict[str, list[dict]] = {}
    for row in rows:
        if row["name"] and len(grouped.setdefault(row["label"], [])) < per_label:
            grouped[row["label"]].append({k: v for k, v in row.items() if k != "label" and v})
    return grouped


def graph_facts(chunk_ids: list[str], limit: int = 25) -> list[dict]:
    """Relationships between entities that were extracted from the given chunks."""
    return db.run(
        "MATCH (c:Chunk)<-[:FROM_CHUNK]-(a)-[r]->(b) WHERE elementId(c) IN $ids AND type(r) <> 'FROM_CHUNK' AND NOT type(r) IN ['NEXT_CHUNK','FROM_DOCUMENT'] "
        "AND a.name IS NOT NULL AND b.name IS NOT NULL "
        "RETURN DISTINCT a.name AS source, [l IN labels(a) WHERE NOT l STARTS WITH '__'][0] AS source_type, type(r) AS relation, "
        "b.name AS target, [l IN labels(b) WHERE NOT l STARTS WITH '__'][0] AS target_type, c.paper_id AS paper_id LIMIT $limit",
        ids=chunk_ids, limit=limit)


def references_of(paper_id: int) -> list[dict]:
    return db.run(
        "MATCH (:Paper {id: $id})-[:HAS_REFERENCE]->(r:Reference) OPTIONAL MATCH (r)-[:IS_PAPER]->(q:Paper) "
        "RETURN coalesce(q.title, r.title) AS title, coalesce(q.year, r.year) AS year, r.raw AS raw, q.id AS in_collection ORDER BY r.id", id=paper_id)


def cited_by(paper_id: int) -> list[dict]:
    return db.run("MATCH (a:Paper)-[:CITES]->(:Paper {id: $id}) RETURN a.id AS id, a.title AS title, a.year AS year, a.venue AS venue ORDER BY a.year, a.id", id=paper_id)


def cites_in_collection(paper_id: int) -> list[dict]:
    return db.run("MATCH (:Paper {id: $id})-[:CITES]->(b:Paper) RETURN b.id AS id, b.title AS title, b.year AS year ORDER BY b.year, b.id", id=paper_id)


def counts() -> dict:
    return {
        "papers": db.run("MATCH (p:Paper) RETURN count(p) AS n")[0]["n"],
        "chunks": db.run("MATCH (c:Chunk) RETURN count(c) AS n")[0]["n"],
        "citations": db.run("MATCH (:Paper)-[r:CITES]->(:Paper) RETURN count(r) AS n")[0]["n"],
    }


def clean(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()
