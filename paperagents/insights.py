"""Collection-wide figures for the Insights and first screens: graph counts, evaluation results, recorded agent timings."""
from __future__ import annotations

import json
import statistics

from . import config, db, demo


def _evaluation() -> dict | None:
    """Summary of eval/results.json, computed the same way as in evaluate.py."""
    path = config.ROOT / "eval" / "results.json"
    if not path.exists():
        return None
    rows = json.loads(path.read_text(encoding="utf-8"))
    prose = [r for r in rows if "retrieved" in r]
    graph = [r for r in rows if "precision" in r]
    if not prose or not graph:
        return None
    mean = lambda values: statistics.mean(v for v in values if v is not None)  # noqa: E731
    return {
        "questions": len(rows), "citation_questions": len(graph),
        "retrieved": mean(r["retrieved"] for r in prose), "verified": mean(r["verified"] for r in prose),
        "precision": mean(r["precision"] for r in graph), "recall": mean(r["recall"] for r in graph),
        "median_seconds": statistics.median(r["seconds"] for r in rows),
    }


def _recorded_runs() -> list[dict]:
    runs = []
    for question, events in demo.load().items():
        steps = [{"agent": e["agent"], "seconds": e["seconds"]} for e in events if e.get("event") == "step"]
        if steps:
            runs.append({"question": question, "steps": steps})
    return runs


def collect() -> dict:
    return {
        "datasets": db.run("MATCH (p:Paper)-[:MENTIONS]->(d:Dataset) RETURN d.name AS name, count(DISTINCT p) AS papers ORDER BY papers DESC, name LIMIT 8"),
        "entity_types": db.run(
            "MATCH (e) UNWIND labels(e) AS type WITH type, count(*) AS count "
            "WHERE type IN ['ModelArchitecture','ResearchMethod','Dataset','ResearchTask','EvaluationMetric','ExperimentalResult','ResearchLimitation'] "
            "RETURN type, count ORDER BY count DESC"),
        "evaluation": _evaluation(),
        "runs": _recorded_runs(),
    }
