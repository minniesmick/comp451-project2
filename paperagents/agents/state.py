"""The shared workflow state. Every agent reads from it and writes only its own keys."""
from __future__ import annotations

from typing import Any, TypedDict


class Memory(TypedDict, total=False):
    last_list: list[int]      # paper ids of the most recent list, so "the first paper" can be resolved
    focus: int | None         # paper the conversation is about


class State(TypedDict, total=False):
    question: str
    memory: Memory
    # written by the planner
    plan: dict[str, Any]      # intent, paper_ids, topic, subtasks
    # written by the graph query agent (text to Cypher)
    graph_query: dict[str, Any]   # cypher, rows, attempts, error
    # written by the retriever
    evidence: list[dict]      # {id: 'E1', kind, paper_id, text, ...}
    graph_facts: list[dict]
    # written by the answer generator
    answer: str
    citations: list[dict]
    items: list[dict]         # structured rows for lists (papers, references)
    table: dict               # side-by-side facts from the graph (compare questions)
    attempts: int
    # written by the verifier
    verification: dict[str, Any]
    # bookkeeping
    trace: list[dict]
