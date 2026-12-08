"""Demo safety net: the questions of the live demo are answered once for real and stored, so the demo can be replayed
at the original speed even when the GPU is busy or Ollama is cold. Record with: python -m paperagents demo-record"""
from __future__ import annotations

import json
import time
from collections.abc import Iterator

from . import config

DEMO_QUESTIONS = [
    "I want to explore research papers about named entity recognition",
    "Show me the details of the first paper",
    "Which papers does this paper cite?",
    "Which papers in this collection cite that paper?",
    "How do BERT and LUKE differ in how they represent entities?",
    "Which datasets are used to evaluate nested NER, and with what results?",
]
FILE = config.EXPORT_DIR / "demo.jsonl"


def load() -> dict[str, list[dict]]:
    if not FILE.exists():
        return {}
    rows = [json.loads(line) for line in FILE.read_text(encoding="utf-8").splitlines() if line.strip()]
    return {row["question"]: row["events"] for row in rows}


def record() -> None:
    """Ask every demo question for real, in order (the follow-ups need the conversation memory), and store the events with their timing."""
    from .server import stream_events

    config.EXPORT_DIR.mkdir(exist_ok=True)
    memory: dict = {}
    rows = []
    for question in DEMO_QUESTIONS:
        events, started = [], time.perf_counter()
        for event in stream_events(question, memory):
            events.append({**event, "t": round(time.perf_counter() - started, 3)})
            if event["event"] == "answer":
                memory = event["memory"]
        rows.append({"question": question, "events": events})
        print(f"recorded: {question[:60]} ({events[-1]['t']} s, {len(events)} events)")
    FILE.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n", encoding="utf-8")


def replay(question: str, speed: float = 1.0) -> Iterator[dict]:
    """The stored events of one question, released at the pace they were recorded (a step never waits longer than 4 s)."""
    events = load().get(question)
    if not events:
        raise KeyError(question)
    last = 0.0
    for event in events:
        wait = min(4.0, max(0.0, event["t"] - last)) / speed
        if wait > 0.002:
            time.sleep(wait)
        last = event["t"]
        yield {k: v for k, v in event.items() if k != "t"}
