"""Agent 2: text and knowledge-graph retrieval. Combines passage search with graph facts into one evidence list."""
from __future__ import annotations

import time

from . import tools
from .state import State


def _row_text(row: dict) -> str:
    parts = []
    for key, value in row.items():
        if isinstance(value, list):
            value = ", ".join(str(v) for v in value[:20]) + (f" and {len(value) - 20} more" if len(value) > 20 else "")
        parts.append(f"{key.replace('_', ' ')}: {value}")
    return "; ".join(parts)[:900]


def _evidence(items: list[dict]) -> list[dict]:
    seen, out = set(), []
    for item in items:
        key = (item.get("paper_id"), item["text"][:80])
        if key in seen:
            continue
        seen.add(key)
        out.append({**item, "id": f"E{len(out) + 1}"})
    return out


def run(state: State) -> dict:
    started = time.time()
    plan = state["plan"]
    intent, ids = plan["intent"], plan["paper_ids"]
    items: list[dict] = []
    table: dict = {}
    facts: list[dict] = []
    chunk_ids: list[str] = []

    if intent == "graph_query":
        # The rows of the generated Cypher query ARE the evidence. Passages next to them pull a small model away from the rows
        # (it answered "only BERT" from 14 rows and "not enough evidence" from 3), so with rows there is no passage search at all.
        for row in (state.get("graph_query") or {}).get("rows", [])[:25]:
            pid = row.get("paper_id")
            items.append({"kind": "graph", "paper_id": pid if isinstance(pid, int) else None, "text": "Knowledge graph query result: " + _row_text(row)})
        intent = "graph_rows" if items else "qa"          # the query failed or found nothing: fall back to searching the texts

    if intent == "explore":
        ranked = tools.rank_papers(plan["topic"], limit=8)
        for p in ranked:
            best = tools.chunk_search(plan["topic"], k=1, paper_ids=[p["id"]])
            snippet = tools.clean(best[0]["text"])[:600] if best else ""
            items.append({"kind": "paper", "paper_id": p["id"], "text": snippet, "title": p["title"], "year": p["year"], "venue": p["venue"], "score": p["score"]})
            chunk_ids += [b["id"] for b in best]
    elif intent == "details":
        pid = ids[0]
        head = tools.opening_chunks(pid, 2)
        results = tools.chunk_search("experimental results F1 score compared with baselines", k=3, paper_ids=[pid])
        for c in head + results:
            items.append({"kind": "passage", "paper_id": pid, "text": tools.clean(c["text"])[:1400]})
            chunk_ids.append(c["id"])
        entities = tools.entities_of(pid)
        if entities:
            items.append({"kind": "graph", "paper_id": pid, "text": "Entities the knowledge graph links to this paper: " + "; ".join(
                f"{label}: " + ", ".join(e["name"] for e in rows) for label, rows in entities.items())})
        items.append({"kind": "graph", "paper_id": pid, "text": f"Citation links: cites {len(tools.cites_in_collection(pid))} papers of the collection and {len(tools.references_of(pid))} reference entries in total; cited by {len(tools.cited_by(pid))} papers of the collection."})
    elif intent == "references":
        refs = tools.references_of(ids[0])
        for r in refs:
            items.append({"kind": "reference", "paper_id": ids[0], "text": r["title"] or r["raw"][:160], "year": r["year"], "in_collection": r["in_collection"]})
    elif intent == "cited_by":
        for p in tools.cited_by(ids[0]):
            items.append({"kind": "paper", "paper_id": p["id"], "text": "", "title": p["title"], "year": p["year"], "venue": p["venue"]})
        if not items:      # nobody in the collection cites it: graph facts on the papers it is connected to through shared citations
            facts = [{"kind": "shared_citation", **row} for row in tools.shared_citations(ids[0])]
    elif intent == "compare":
        table = tools.comparison_table(ids[:4])
        for column, grouped in zip(table["columns"], [tools.entities_of(c["paper_id"], per_label=5) for c in table["columns"]]):
            if grouped:
                items.append({"kind": "graph", "paper_id": column["paper_id"], "text": f"Knowledge graph facts for {column['short']}: " + "; ".join(
                    f"{label}: " + ", ".join(e["name"] + (f" ({e['value']})" if e.get("value") else "") for e in rows) for label, rows in grouped.items())})
        for pid in ids[:4]:
            for hit in tools.chunk_search(state["question"], k=3, paper_ids=[pid]):
                items.append({"kind": "passage", "paper_id": pid, "text": tools.clean(hit["text"])[:1000]})
                chunk_ids.append(hit["id"])
    elif intent == "graph_rows":
        pass
    else:  # qa
        scope = ids or None
        for sub in plan["subtasks"]:
            hits = tools.chunk_search(sub, k=5, paper_ids=scope)
            for hit in hits:
                items.append({"kind": "passage", "paper_id": hit["paper_id"], "text": tools.clean(hit["text"])[:1100]})
                chunk_ids.append(hit["id"])
        if not scope:
            # a question about "which paper" must see the best passage of the best-matching papers, not only the best passages overall
            candidates = [r["id"] for r in tools.rank_papers(state["question"], limit=4)]
            candidates += [pid for pid in tools.title_matches(state["question"]) if pid not in candidates]
            for pid in candidates:
                for hit in tools.chunk_search(state["question"], k=1, paper_ids=[pid]):
                    items.append({"kind": "passage", "paper_id": pid, "text": tools.clean(hit["text"])[:1100]})
                    chunk_ids.append(hit["id"])
        for pid in ids[:3]:
            entities = tools.entities_of(pid, per_label=5)
            if entities:
                items.append({"kind": "graph", "paper_id": pid, "text": f"Knowledge graph entities of this paper: " + "; ".join(
                    f"{label}: " + ", ".join(e["name"] for e in rows) for label, rows in entities.items())})

    if chunk_ids and intent in ("details", "qa", "explore", "compare"):
        facts = tools.graph_facts(chunk_ids)
        if facts and intent != "explore":
            items.append({"kind": "graph", "paper_id": None, "text": "Graph relations: " + "; ".join(
                f"{f['source']} -{f['relation']}-> {f['target']}" for f in facts[:14])})
    evidence = _evidence(items) if intent in ("details", "qa", "compare", "graph_rows") else [{**item, "id": f"E{i + 1}"} for i, item in enumerate(items)]
    note = f"{len(evidence)} evidence item(s), {len(facts)} graph fact(s)"
    return {"evidence": evidence, "graph_facts": facts, **({"table": table} if intent == "compare" else {}),
            "trace": [*(state.get("trace") or []), {"agent": "retriever", "note": note, "seconds": round(time.time() - started, 1)}]}
