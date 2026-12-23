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
    lowered = text.lower().strip(" .?!")
    if last_list:
        for word, number in ORDINALS.items():
            # "the first paper", "the second one" or just "the last"; not "the last layer" or "the first paper to use CNNs"
            if re.search(r"\b" + word + r"\s+(paper|one|study|article|work)\b(?!\s+(to|that|which|who)\b)|(^|\bthe\s+)" + word + r"$", lowered):
                index = number - 1 if number > 0 else len(last_list) - 1
                if 0 <= index < len(last_list):
                    return last_list[index]
    if focus and re.search(r"\b(this|that|the same|the) (paper|work|study|article)\b|^(it|this|that)$", lowered):
        return focus
    if not fuzzy:
        return None
    papers = all_papers()
    exact = [p["id"] for p in papers if lowered in (p["short"].lower(), p["title"].lower())]
    if len(exact) == 1:
        return exact[0]
    scored = []
    for p in papers:
        # the short name counts only as a whole word: "BERT" must not match inside "SciBERT" or "RoBERTa"
        named = re.search(r"(?<![\w-])" + re.escape(p["short"].lower()) + r"(?![\w-])", lowered)
        score = max(fuzz.partial_ratio(lowered, p["title"].lower()) if len(lowered) >= 6 else 0, 100 if named else 0)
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
    # Both indexes rank the whole collection and the paper filter comes after, so a scoped search has to ask for every chunk:
    # with only the top few, a paper whose chunks rank lower would get no passage at all.
    n = db.run("MATCH (c:Chunk) RETURN count(c) AS n")[0]["n"] if paper_ids else k * 4
    flt = "WHERE $ids IS NULL OR node.paper_id IN $ids"
    semantic = db.run(
        f"CALL db.index.vector.queryNodes($index, $n, $vec) YIELD node, score {flt} "
        "RETURN elementId(node) AS key, node.text AS text, node.paper_id AS paper_id, node.index AS idx, score",
        index=config.VECTOR_INDEX, n=n, vec=vector, ids=paper_ids)
    lexical = db.run(
        f"CALL db.index.fulltext.queryNodes($index, $q, {{limit: $n}}) YIELD node, score {flt} "
        "RETURN elementId(node) AS key, node.text AS text, node.paper_id AS paper_id, node.index AS idx, score",
        index=config.FULLTEXT_INDEX, q=_lucene(query), n=n, ids=paper_ids)
    fused: dict[str, dict] = {}
    for ranking in (semantic, lexical):
        for rank, row in enumerate(ranking):
            entry = fused.setdefault(row["key"], {**row, "rrf": 0.0})
            entry["rrf"] += 1.0 / (60 + rank)
    hits = sorted(fused.values(), key=lambda r: -r["rrf"])[:k]
    for hit in hits:
        hit["id"] = hit.pop("key")
    db.note("search", query=query[:160], scoped_to=paper_ids, hits=[
        {"paper_id": h["paper_id"], "score": round(h["score"], 3), "rrf": round(h["rrf"], 4), "in_vector": any(r["key"] == h["id"] for r in semantic), "in_text": any(r["key"] == h["id"] for r in lexical)}
        for h in hits[:6]])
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


_TITLE_STOP = set("which what how do does paper papers the a an of for on in and to with by via is are use uses used using this that "
                  "from as study studies named entity entities recognition ner".split())


def _stem(word: str) -> str:
    for suffix in ("ations", "ation", "ings", "ing", "ers", "ed", "es"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 4:
            return word[: -len(suffix)]
    return word[:-1] if word.endswith("s") and len(word) >= 4 else word


def _title_words(text: str) -> set[str]:
    return {_stem(w) for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in _TITLE_STOP and len(w) > 2}


def title_matches(query: str, minimum: int = 3, limit: int = 3) -> list[int]:
    """Papers whose title shares the most content words with the question (stemmed, stop words and the collection's common words removed).

    Questions like "which paper pretrains a language model on scientific text" often repeat the title in other words, while the
    passages describe the method generically; this catches those papers. Only papers within two words of the best match count.
    """
    words = _title_words(query)
    scored = sorted(((len(words & _title_words(p["title"])), p["id"]) for p in all_papers()), reverse=True)
    best = scored[0][0] if scored else 0
    return [pid for overlap, pid in scored if overlap >= max(minimum, best - 2)][:limit]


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


def shared_citations(paper_id: int, limit: int = 5) -> list[dict]:
    """For each collection paper that paper_id cites, the other collection papers that also cite it (bibliographic coupling)."""
    return db.run(
        "MATCH (:Paper {id: $id})-[:CITES]->(c:Paper) OPTIONAL MATCH (o:Paper)-[:CITES]->(c) WHERE o.id <> $id "
        "WITH c, o ORDER BY o.year DESC, o.id WITH c, collect(o {.id, .title, .short, .year}) AS others "
        "RETURN c.id AS id, c.title AS title, c.short AS short, c.year AS year, size(others) AS n, others[0..$limit] AS others "
        "ORDER BY n DESC, c.year", id=paper_id, limit=limit)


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


# ---------------------------------------------------------------- views of the knowledge graph for the interface

TABLE_ROWS = [
    ("Models and methods", ["ModelArchitecture", "ResearchMethod"], 4),
    ("Datasets", ["Dataset"], 4),
    ("Tasks", ["ResearchTask"], 3),
    ("Metrics", ["EvaluationMetric"], 3),
    ("Reported results", ["ExperimentalResult"], 4),
    ("Limitations", ["ResearchLimitation"], 2),
]


def comparison_table(paper_ids: list[int]) -> dict:
    """Side-by-side facts of the papers, straight from the knowledge graph (what the extraction found, most mentioned first)."""
    columns, per_paper = [], []
    for pid in paper_ids:
        p = paper(pid)
        if not p:
            continue
        columns.append({"paper_id": pid, "title": p["title"], "short": p["short"], "year": p["year"], "group": p["group"]})
        per_paper.append(entities_of(pid, per_label=6))
    rows = []
    for label, kinds, limit in TABLE_ROWS:
        cells = []
        for grouped in per_paper:
            merged = sorted([e for k in kinds for e in grouped.get(k, [])], key=lambda e: -e.get("mentions", 0))[:limit]
            cells.append([(f"{e['name']} ({e['value']})" if e.get("value") and e["value"] not in e["name"] else e["name"]) for e in merged])
        if any(cells):
            rows.append({"label": label, "cells": cells})
    return {"columns": columns, "rows": rows}


ENTITY_COLORS = ["ModelArchitecture", "ResearchMethod", "Dataset", "ResearchTask", "EvaluationMetric", "ExperimentalResult", "ResearchLimitation"]


def paper_subgraph(paper_id: int, per_label: int = 6) -> dict:
    """The entities the graph holds for one paper and the relations between them, for the graph view."""
    rows = db.run(
        "MATCH (:Paper {id: $id})-[:HAS_CHUNK]->(c:Chunk)<-[:FROM_CHUNK]-(e) "
        "WHERE any(l IN labels(e) WHERE l IN $labels) AND e.name IS NOT NULL "
        "WITH e, [l IN labels(e) WHERE l IN $labels][0] AS label, count(DISTINCT c) AS mentions "
        "RETURN elementId(e) AS id, label, e.name AS name, e.value AS value, mentions ORDER BY mentions DESC",
        id=paper_id, labels=ENTITY_LABELS)
    seen: dict[str, int] = {}
    nodes = []
    for row in rows:
        if seen.get(row["label"], 0) >= per_label:
            continue
        seen[row["label"]] = seen.get(row["label"], 0) + 1
        nodes.append({"id": row["id"], "type": row["label"], "name": row["name"][:80], "value": row.get("value"), "mentions": row["mentions"]})
    ids = [n["id"] for n in nodes]
    links = db.run(
        "MATCH (a)-[r]->(b) WHERE elementId(a) IN $ids AND elementId(b) IN $ids AND NOT type(r) IN ['FROM_CHUNK', 'MENTIONS', 'NEXT_CHUNK'] "
        "RETURN DISTINCT elementId(a) AS s, elementId(b) AS t, type(r) AS type", ids=ids) if ids else []
    return {"paper": paper(paper_id), "nodes": nodes, "links": links}


def entity_papers(entity_id: str) -> list[dict]:
    """Papers whose text mentions one entity of the graph (entities with the same label and name are one node)."""
    return db.run(
        "MATCH (p:Paper)-[:MENTIONS]->(e) WHERE elementId(e) = $id RETURN p.id AS id, p.short AS short, p.title AS title, p.year AS year, p.group AS `group` ORDER BY p.year, p.id",
        id=entity_id)
