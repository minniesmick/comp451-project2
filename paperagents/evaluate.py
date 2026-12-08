"""Small, honest evaluation: 20 questions with known answers. Writes eval/results.json and eval/RESULTS.md.

lookup / compare : the gold papers come from reading the collection; we check whether they were retrieved as evidence and
                   whether the answer cites or lists them, how many sentences carry a citation, how many the verifier supports.
cited_by / references : the gold set is computed from the citation graph, so the answer must match it exactly.
"""
from __future__ import annotations

import json
import re
import statistics
import time

from . import config
from .agents import tools, verifier, workflow

QUESTIONS = config.ROOT / "eval" / "questions.json"


def _graph_gold(spec: dict) -> set[int]:
    if "cited_by" in spec:
        return {r["id"] for r in tools.cited_by(spec["cited_by"])}
    return {r["in_collection"] for r in tools.references_of(spec["references"]) if r["in_collection"]}


def _evaluate_one(item: dict) -> dict:
    started = time.perf_counter()
    result = workflow.ask(item["q"])
    latency = time.perf_counter() - started
    plan = result.get("plan", {})
    evidence_ids = {e["paper_id"] for e in result.get("evidence", []) if e.get("paper_id")}
    answer_ids = {c["paper_id"] for c in result.get("citations", []) if c.get("paper_id")} | {i["paper_id"] for i in result.get("items", []) if i.get("paper_id")}
    row = {"question": item["q"], "type": item["type"], "intent": plan.get("intent"), "seconds": round(latency, 1)}
    if "graph" in item:
        gold = _graph_gold(item["graph"])
        got = answer_ids if item["type"] == "cited_by" else {i["paper_id"] for i in result.get("items", [])}
        row.update(gold=sorted(gold), got=sorted(got), precision=round(len(got & gold) / len(got), 2) if got else 0.0,
                   recall=round(len(got & gold) / len(gold), 2) if gold else 1.0)
        return row
    gold = set(item["gold"])
    verification = result.get("verification") or {}
    sentences = verifier.sentences(result.get("answer", ""))
    row.update(
        gold=sorted(gold), retrieved=round(len(gold & evidence_ids) / len(gold), 2), cited=round(len(gold & answer_ids) / len(gold), 2),
        hit=bool(gold & answer_ids), verified=(round(verification["supported"] / verification["checked"], 2) if verification.get("checked") else None),
        with_citation=round(sum(bool(re.search(r"\[E\d+\]", s)) for s in sentences) / len(sentences), 2) if sentences else None)
    return row


def run() -> None:
    items = json.loads(QUESTIONS.read_text(encoding="utf-8"))
    rows = []
    for n, item in enumerate(items, 1):
        row = _evaluate_one(item)
        rows.append(row)
        print(f"{n:2d}/{len(items)} {row['seconds']:5.1f}s  {item['q'][:70]}")
    (config.ROOT / "eval" / "results.json").write_text(json.dumps(rows, indent=1, ensure_ascii=False), encoding="utf-8")

    prose = [r for r in rows if "retrieved" in r]
    graph_rows = [r for r in rows if "precision" in r]
    mean = lambda values: round(statistics.mean(v for v in values if v is not None), 2)  # noqa: E731
    seconds = sorted(r["seconds"] for r in rows)
    summary = [
        ("Questions", f"{len(rows)} ({len(prose)} lookup and comparison, {len(graph_rows)} citation-graph)"),
        ("Gold paper retrieved as evidence", f"{mean(r['retrieved'] for r in prose):.0%}"),
        ("At least one gold paper cited in the answer", f"{sum(r['hit'] for r in prose)}/{len(prose)}"),
        ("Share of gold papers cited", f"{mean(r['cited'] for r in prose):.0%}"),
        ("Answer sentences carrying a citation", f"{mean(r['with_citation'] for r in prose):.0%}"),
        ("Sentences the verifier supports", f"{mean(r['verified'] for r in prose):.0%}"),
        ("Citation questions: precision / recall against the graph", f"{mean(r['precision'] for r in graph_rows):.0%} / {mean(r['recall'] for r in graph_rows):.0%}"),
        ("Latency, median / slowest", f"{statistics.median(seconds):.1f} s / {seconds[-1]:.1f} s"),
    ]
    lines = ["# Evaluation", "", f"Model `{config.LLM_MODEL}`, embeddings `{config.EMBED_MODEL}`, 20 questions (`eval/questions.json`).", "", "| Measure | Result |", "|---|---|"]
    lines += [f"| {k} | {v} |" for k, v in summary]
    lines += ["", "## Per question", "", "| # | Question | Intent | Retrieved | Cited | Verified | s |", "|---|---|---|---|---|---|---|"]
    for n, r in enumerate(rows, 1):
        if "precision" in r:
            lines.append(f"| {n} | {r['question']} | {r['intent']} | P {r['precision']:.0%} | R {r['recall']:.0%} | n/a | {r['seconds']} |")
        else:
            lines.append(f"| {n} | {r['question']} | {r['intent']} | {r['retrieved']:.0%} | {r['cited']:.0%} | {'n/a' if r['verified'] is None else format(r['verified'], '.0%')} | {r['seconds']} |")
    (config.ROOT / "eval" / "RESULTS.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(f"{k}: {v}" for k, v in summary))
