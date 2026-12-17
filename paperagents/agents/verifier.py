"""Agent 4: verification. Checks that every sentence of a written answer is backed by the evidence it cites."""
from __future__ import annotations

import re
import time

from .. import llm
from .state import State

SYSTEM = (
    "You are a strict fact checker. You get numbered evidence and numbered answer sentences. A sentence is SUPPORTED only if the evidence "
    "it cites (or, when it cites none, any evidence) clearly states what the sentence says. Numbers and names must match. "
    'Answer with JSON: {"unsupported": [sentence numbers]}. Use an empty list if all are supported.'
)


def sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z\[])", text.strip()) if s.strip()]


def run(state: State) -> dict:
    started = time.time()
    answer, evidence = state["answer"], state.get("evidence") or []
    if state["plan"]["intent"] == "graph_query" and answer.startswith("The knowledge graph returned"):
        # every line of this answer is a database row copied as it is: there is no model-written claim to check
        rows = len(evidence)
        return {"verification": {"checked": rows, "unsupported": [], "supported": rows},
                "trace": [*(state.get("trace") or []), {"agent": "verifier", "note": f"{rows} database row(s) copied unchanged", "seconds": 0.0}]}
    parts = sentences(answer)
    valid_tags = {e["id"] for e in evidence}
    listing = "\n\n".join(f"[{e['id']}] {e['text']}" for e in evidence)
    numbered = "\n".join(f"{i}. {s}" for i, s in enumerate(parts, 1))
    verdict = llm.chat_json(SYSTEM, f"Evidence:\n{listing}\n\nAnswer sentences:\n{numbered}") if parts and evidence else {}
    bad = {n for n in verdict.get("unsupported", []) if isinstance(n, int) and 1 <= n <= len(parts)}
    for i, s in enumerate(parts, 1):                       # a tag that points to nothing is also a failure
        if any(tag not in valid_tags for tag in re.findall(r"\[(E\d+)\]", s)):
            bad.add(i)
    unsupported = [parts[i - 1] for i in sorted(bad)]
    result = {"checked": len(parts), "unsupported": unsupported, "supported": len(parts) - len(unsupported)}
    update: dict = {"verification": result}
    if unsupported and state.get("attempts", 0) >= 2:      # second round still failing: keep only what is backed
        kept = " ".join(s for i, s in enumerate(parts, 1) if i not in bad)
        update["answer"] = kept or "The collection does not contain enough evidence to answer this reliably."
        result["removed"] = len(unsupported)
    note = f"{result['supported']}/{result['checked']} sentences supported" + (", retry requested" if unsupported and state.get("attempts", 0) < 2 else "")
    update["trace"] = [*(state.get("trace") or []), {"agent": "verifier", "note": note, "seconds": round(time.time() - started, 1)}]
    return update
