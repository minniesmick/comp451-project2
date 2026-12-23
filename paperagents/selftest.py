"""Quick checks that need Neo4j but no LLM: python -m paperagents selftest

Runs in a few seconds, so it can be used right before the demo. The LLM and the embedding model are replaced by stand-ins here,
which checks that the agents are wired together correctly; answer quality is measured by `evaluate`, which uses the real models.
"""
from __future__ import annotations

import json
import random
from contextlib import contextmanager
from unittest import mock

from . import config, llm


def _check(name: str, ok: bool, detail: str = "") -> bool:
    print(f"  {'ok  ' if ok else 'FAIL'} {name}" + (f": {detail}" if detail else ""))
    return ok


@contextmanager
def _stand_in_models(plan: dict, cypher: str | None = None):
    """Replace Ollama: the planner gets `plan`, the graph agent gets `cypher`, writers get a fixed cited sentence."""
    def chat_json(system: str, user: str) -> dict:
        if system.startswith("You are the planning agent"):
            return plan
        if system.startswith("You are the graph query agent"):
            return {"cypher": cypher or ""}
        if system.startswith("You are a strict fact checker"):
            return {"unsupported": []}
        return {}

    rng = random.Random(0)
    with mock.patch.object(llm, "chat_json", side_effect=chat_json), \
         mock.patch.object(llm, "chat_stream", side_effect=lambda *a, **k: iter(["The graph lists these papers. [E1]"])), \
         mock.patch.object(llm, "embed", side_effect=lambda texts: [[rng.uniform(-1, 1) for _ in range(config.EMBED_DIM)] for _ in texts]):
        yield


def run() -> None:
    from .agents import graph_query, planner, tools, workflow

    results = []
    print("Knowledge graph")
    counts = tools.counts()
    results.append(_check("25 papers, chunks and citations loaded", counts["papers"] == 25 and counts["chunks"] > 0 and counts["citations"] > 0,
                          json.dumps(counts)))

    questions = json.loads((config.ROOT / "eval" / "questions.json").read_text(encoding="utf-8"))

    print("Title matching for 'which paper' questions")
    lookups = [q for q in questions if q.get("type") == "lookup"]
    hits = sum(bool(set(q["gold"]) & set(tools.title_matches(q["q"]))) for q in lookups)
    results.append(_check("gold paper among title matches", hits >= len(lookups) * 0.7, f"{hits}/{len(lookups)}"))

    print("Paper names")
    papers = tools.all_papers()
    wrong = [p["short"] for p in papers for text in (p["short"], p["title"], f"the {p['short']} paper") if tools.resolve_paper(text) != p["id"]]
    results.append(_check("short names and titles find their paper", not wrong, ", ".join(wrong)))
    listed = [25, 2, 16]
    phrases = {"the first paper": 25, "Show me the details of the second one": 2, "the last": 16, "RoBERTa": None,
               "Which model was the first to use CNNs?": None, "What happens in the last layer?": None, "the first paper to use CNNs": None}
    wrong = [text for text, expected in phrases.items() if tools.resolve_paper(text, listed) != expected]
    results.append(_check("'first', 'last' only mean the list when a paper is meant", not wrong, ", ".join(wrong)))
    with _stand_in_models({"intent": "compare", "paper_mentions": ["BERT", "LUKE"], "topic": "NER", "subtasks": []}):
        lookup = planner.run({"question": "Which paper evaluates BERT and LUKE?"})["plan"]
        about = planner.run({"question": "What does the BERT paper say about LUKE?"})["plan"]
        versus = planner.run({"question": "How do BERT and LUKE differ?"})["plan"]
    results.append(_check("'which paper' searches the whole collection, a comparison stays on its papers",
                          (lookup["intent"], lookup["paper_ids"], versus["intent"], versus["paper_ids"], about["paper_ids"]) == ("qa", [], "compare", [8, 9], [8, 9])))

    print("Graph query agent safety")
    for bad in ("MATCH (n) DETACH DELETE n", "CALL db.labels() YIELD label RETURN label", "MATCH (p:Paper) SET p.x = 1 RETURN p"):
        try:
            graph_query.check(bad)
            results.append(_check(f"rejects: {bad}", False))
        except ValueError:
            results.append(_check(f"rejects: {bad}", True))
    try:
        graph_query.execute("MATCH (p:Paper {id: 1}) SET p.selftest = 1 RETURN p.id")
        results.append(_check("read-only transaction blocks writes", False))
    except Exception:  # noqa: BLE001 - any refusal is the expected outcome
        results.append(_check("read-only transaction blocks writes", True))

    print("Workflow wiring (stand-in models)")
    plan = {"intent": "graph_query", "paper_mentions": [], "topic": "datasets", "subtasks": ["datasets used by most papers"]}
    cypher = "MATCH (p:Paper)-[:MENTIONS]->(d:Dataset) RETURN d.name AS dataset, count(DISTINCT p) AS papers ORDER BY papers DESC LIMIT 5"
    with _stand_in_models(plan, cypher):
        final = workflow.ask("Which datasets are used by the most papers?")
    agents = [step["agent"] for step in final.get("trace", [])]
    results.append(_check("graph question runs planner, graph query, retriever, answerer, verifier",
                          agents == ["planner", "graph_query", "retriever", "answerer", "verifier"], " -> ".join(agents)))
    rows = final.get("graph_query", {}).get("rows", [])
    results.append(_check("generated query rows become evidence", bool(rows) and final["evidence"][0]["text"].startswith("Knowledge graph query result"),
                          f"{len(rows)} rows"))
    with _stand_in_models({"intent": "cited_by", "paper_mentions": ["BERT"], "topic": "BERT", "subtasks": []}):
        final = workflow.ask("Which papers in this collection cite BERT?")
    results.append(_check("citation question answered from CITES edges", len(final.get("items", [])) == len(tools.cited_by(8)),
                          f"{len(final.get('items', []))} papers"))

    print(f"\n{sum(results)}/{len(results)} checks passed")
    if not all(results):
        raise SystemExit(1)
