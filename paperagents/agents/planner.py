"""Agent 1: question understanding and planning."""
from __future__ import annotations

import time

from .. import llm
from . import tools
from .state import State

INTENTS = {
    "explore": "the user wants papers about a topic (list, find, explore)",
    "details": "the user wants the details or a summary of ONE specific paper",
    "references": "which papers does a given paper cite (its reference list)",
    "cited_by": "which papers in the collection cite a given paper",
    "qa": "any other research question: compare methods, datasets, results, limitations, explain a concept",
}

SYSTEM = (
    "You are the planning agent of a research paper assistant. The collection has 25 papers on named entity recognition (NER): "
    "general and CoNLL-2003 NER, nested NER and biomedical NER. Understand the user's question and plan the work. "
    "Answer with JSON only: "
    '{"intent": one of ' + str(list(INTENTS)) + ', "paper_mentions": [text that names a paper, e.g. "the first paper", "BERT", "this paper"], '
    '"topic": "short search phrase", "subtasks": ["1 to 3 short retrieval sub-questions"]}. '
    "Intent meanings: " + "; ".join(f"{k} = {v}" for k, v in INTENTS.items()) + ". "
    "For 'compare' questions use intent qa and put every compared item in paper_mentions or subtasks."
)


def run(state: State) -> dict:
    started = time.time()
    memory = state.get("memory") or {}
    context = ""
    if memory.get("last_list"):
        context += f"The previous answer listed papers with ids {memory['last_list']} in this order. "
    if memory.get("focus"):
        focus = tools.paper(memory["focus"])
        context += f"The conversation is currently about paper {focus['id']}: {focus['title']}. "
    plan = llm.chat_json(SYSTEM, f"{context}\nQuestion: {state['question']}")
    intent = plan.get("intent") if plan.get("intent") in INTENTS else "qa"
    mentions = [m for m in plan.get("paper_mentions") or [] if isinstance(m, str)]
    paper_ids: list[int] = []
    for mention in mentions:
        resolved = tools.resolve_paper(mention, memory.get("last_list"), memory.get("focus"))
        if resolved and resolved not in paper_ids:
            paper_ids.append(resolved)
    if not paper_ids:      # the question itself may say "the first paper" or "this paper"; no fuzzy title guess here
        resolved = tools.resolve_paper(state["question"], memory.get("last_list"), memory.get("focus"), fuzzy=False)
        if resolved:
            paper_ids.append(resolved)
    if intent in ("details", "references", "cited_by") and not paper_ids:
        intent = "explore"          # no paper could be identified: fall back to a topic search
    topic = plan.get("topic") if isinstance(plan.get("topic"), str) and plan.get("topic") else state["question"]
    subtasks = [s for s in plan.get("subtasks") or [] if isinstance(s, str)][:3] or [state["question"]]
    agents = ["retriever", "answerer"] + (["verifier"] if intent in ("details", "qa") else [])
    result = {"intent": intent, "paper_ids": paper_ids, "topic": topic, "subtasks": subtasks, "agents": agents}
    note = f"intent {intent}" + (f", paper {paper_ids}" if paper_ids else "") + f", {len(subtasks)} subtask(s)"
    return {"plan": result, "attempts": 0, "trace": [*(state.get("trace") or []), {"agent": "planner", "note": note, "plan": result, "seconds": round(time.time() - started, 1)}]}
