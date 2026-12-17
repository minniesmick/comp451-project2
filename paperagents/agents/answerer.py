"""Agent 3: answer generation. Lists come straight from the graph; prose answers are written by the LLM from the evidence only."""
from __future__ import annotations

import re
import time

from langgraph.config import get_stream_writer

from .. import llm
from . import tools
from .state import State

WRITE_SYSTEM = (
    "You are the answer-writing agent of a research paper assistant. Use ONLY the numbered evidence. "
    "Write a clear, compact answer (at most 180 words, no headings). After every sentence that states a fact, add the evidence tags "
    "that support it, like [E2] or [E1][E3]. When comparing methods, architectures, datasets or results, name each item and say how they differ. "
    "Give numbers exactly as written in the evidence. If the evidence does not answer the question, say so plainly. Refer to papers by their short title, never by a number. Never invent paper titles or numbers."
)
WHY_SYSTEM = (
    "For each paper below you get the user's topic and a passage. Write ONE short sentence (max 22 words) saying why the paper is relevant to the topic, "
    'using only its passage. Never start with the word "Paper" and a number, and do not repeat the title. Answer with JSON: {"<paper id>": "<sentence>"}.'
)


def _evidence_text(evidence: list[dict]) -> str:
    lines = []
    for e in evidence:
        who = ""
        if e.get("paper_id"):
            p = tools.paper(e["paper_id"])
            who = f' (from "{p["title"]}", {p["year"]})'
        lines.append(f"[{e['id']}]{who} {e['text']}")
    return "\n\n".join(lines)


def _citations(answer: str, evidence: list[dict]) -> list[dict]:
    used = []
    by_id = {e["id"]: e for e in evidence}
    for tag in dict.fromkeys(re.findall(r"\[(E\d+)\]", answer)):
        e = by_id.get(tag)
        if not e:
            continue
        p = tools.paper(e["paper_id"]) if e.get("paper_id") else None
        used.append({"id": tag, "paper_id": e.get("paper_id"), "paper": p["title"] if p else None,
                     "year": p["year"] if p else None, "passage": e["text"][:500], "kind": e["kind"]})
    return used


def run(state: State) -> dict:
    started = time.time()
    plan, evidence = state["plan"], state.get("evidence") or []
    intent = plan["intent"]
    items: list[dict] = []
    answer, memory = "", dict(state.get("memory") or {})

    if intent == "explore":
        why = llm.chat_json(WHY_SYSTEM, f"Topic: {plan['topic']}\n\n" + "\n\n".join(f"Paper {e['paper_id']}: {e['title']}\nPassage: {e['text']}" for e in evidence)) if evidence else {}
        lines = [f"I found {len(evidence)} papers in the collection that match **{plan['topic']}**. The most relevant ones:"]
        for rank, e in enumerate(evidence, 1):
            sentence = why.get(str(e["paper_id"])) if isinstance(why, dict) else None
            lines.append(f"{rank}. **{e['title']}** ({e['venue']})" + (f": {sentence} [{e['id']}]" if sentence else f" [{e['id']}]"))
            items.append({"paper_id": e["paper_id"], "title": e["title"], "year": e["year"], "venue": e["venue"]})
        lines.append("\nSay *show me the details of the first paper* to open one, or ask which papers it cites.")
        answer = "\n".join(lines)
        memory["last_list"] = [i["paper_id"] for i in items]
    elif intent == "references":
        p = tools.paper(plan["paper_ids"][0])
        inside = [e for e in evidence if e.get("in_collection")]
        lines = [f"**{p['title']}** lists {len(evidence)} references; {len(inside)} of them are in this collection."]
        if inside:
            lines.append("\nIn the collection:")
            lines += [f"- {e['text']} ({e['year']}) → paper {e['in_collection']}" for e in inside]
        lines.append("\nOther references, for example:")
        lines += [f"- {e['text']}" + (f" ({e['year']})" if e.get("year") else "") for e in evidence if not e.get("in_collection")][:12]
        answer = "\n".join(lines)
        items = [{"paper_id": e["in_collection"], "title": e["text"], "year": e["year"]} for e in inside]
        memory["last_list"] = [i["paper_id"] for i in items] or memory.get("last_list", [])
        memory["focus"] = p["id"]
    elif intent == "cited_by":
        p = tools.paper(plan["paper_ids"][0])
        if evidence:
            lines = [f"{len(evidence)} papers in the collection cite **{p['title']}**:"]
            lines += [f"{i}. **{e['title']}** ({e['venue']}) [{e['id']}]" for i, e in enumerate(evidence, 1)]
        else:
            newer = sum(1 for q in tools.all_papers() if q["year"] > p["year"])
            when = "it is one of the newest papers in the collection" if not newer else f"only {newer} of the other papers were published after it"
            lines = [f"No paper in the collection cites **{p['title']}** ({p['year']}); {when}."]
            shared = [f for f in state.get("graph_facts") or [] if f.get("kind") == "shared_citation" and f["others"]]
            if shared:
                lines.append("\nIt is linked to the collection through the papers it cites. These papers cite the same works:")
                for f in shared:
                    names = ", ".join(f"{o['short']} ({o['year']})" for o in f["others"])
                    more = f" and {f['n'] - len(f['others'])} more" if f["n"] > len(f["others"]) else ""
                    lines.append(f"- **{f['title']}** ({f['year']}) is also cited by {names}{more}.")
                lines.append("\nAsk *which papers cite the first one* to follow a citation chain.")
            answer = "\n".join(lines)
            items = [{"paper_id": f["id"], "title": f["title"], "year": f["year"]} for f in shared]
            memory["last_list"] = [i["paper_id"] for i in items] or memory.get("last_list", [])
            memory["focus"] = p["id"]
            citations = _citations(answer, evidence)
            return {"answer": answer, "citations": citations, "items": items, "memory": memory, "attempts": state.get("attempts", 0) + 1,
                    "trace": [*(state.get("trace") or []), {"agent": "answerer", "note": f"no citing paper, {len(shared)} shared citation(s)", "seconds": round(time.time() - started, 1)}]}
        answer = "\n".join(lines)
        items = [{"paper_id": e["paper_id"], "title": e["title"], "year": e["year"], "venue": e["venue"]} for e in evidence]
        memory["last_list"] = [i["paper_id"] for i in items] or memory.get("last_list", [])
        memory["focus"] = p["id"]
    elif intent == "graph_query" and evidence and evidence[0]["text"].startswith("Knowledge graph query result: "):
        # The rows come from the database, so they are listed as they are: a small model asked to restate them tends to say the evidence
        # does not answer the question. Counts stay exactly the numbers the query returned.
        lines = [f"The knowledge graph returned {len(evidence)} result{'' if len(evidence) == 1 else 's'} for this question:"]
        for e in evidence:
            lines.append(f"- {e['text'][len('Knowledge graph query result: '):]} [{e['id']}]")
        if any(re.search(r"(^|; )papers: \d+", e["text"]) for e in evidence):
            lines.append("\nA count is the number of papers whose text mentions the item.")
        answer = "\n".join(lines)
        items = [{"paper_id": q["id"], "title": q["title"], "year": q["year"], "venue": q["venue"]} for q in (tools.paper(e["paper_id"]) for e in evidence if e.get("paper_id")) if q]
        memory["last_list"] = [i["paper_id"] for i in items] or memory.get("last_list", [])
    else:
        feedback = ""
        if state.get("verification", {}).get("unsupported"):
            feedback = "\n\nA reviewer found these sentences NOT supported by the evidence; fix or drop them:\n" + "\n".join(f"- {s}" for s in state["verification"]["unsupported"])
        question = state["question"]
        if intent == "graph_query":
            question += (" (Evidence items marked 'Knowledge graph query result' are rows of a database query over the whole collection: "
                         "base counts and rankings on them, and say that they count papers whose text mentions the item.)")
        if intent == "compare":
            question += (" (Answer exactly what is asked, starting with the main difference, and say for EACH paper what its own passages say on that point. "
                         "Use the knowledge-graph facts only where they bear on the question, and quote scores only when the question is about results. "
                         "Do not say what a paper does unless a passage from that paper says it; if a paper's passages are silent on the point, say so. "
                         "A table of graph facts is shown next to your answer, so do not repeat it.)")
        user = f"Question: {question}\n\nEvidence:\n{_evidence_text(evidence)}{feedback}"
        writer = get_stream_writer()
        writer({"reset": True})                     # a new round starts: the interface clears the text it showed so far
        pieces: list[str] = []
        for piece in llm.chat_stream(WRITE_SYSTEM, user, temperature=0.2):
            pieces.append(piece)
            writer({"token": piece})
        answer = re.sub(r"<think>.*?</think>", "", "".join(pieces), flags=re.S).strip()
        if intent == "details" and plan["paper_ids"]:
            memory["focus"] = plan["paper_ids"][0]
    citations = _citations(answer, evidence)
    return {"answer": answer, "citations": citations, "items": items, "memory": memory, "attempts": state.get("attempts", 0) + 1,
            "trace": [*(state.get("trace") or []), {"agent": "answerer", "note": f"{len(answer.split())} words, {len(citations)} citation(s)", "seconds": round(time.time() - started, 1)}]}
