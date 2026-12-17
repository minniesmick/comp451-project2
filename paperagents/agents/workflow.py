"""The LangGraph workflow: planner -> (graph query) -> retriever -> answerer -> verifier (-> answerer again when claims are unsupported)."""
from __future__ import annotations

from functools import lru_cache

from langgraph.graph import END, START, StateGraph

from . import answerer, graph_query, planner, retriever, tools, verifier
from .state import State


def _after_plan(state: State) -> str:
    return "graph_query" if "graph_query" in state["plan"]["agents"] else "retriever"


def _after_answer(state: State) -> str:
    return "verifier" if "verifier" in state["plan"]["agents"] else END


def _after_verify(state: State) -> str:
    unsupported = state.get("verification", {}).get("unsupported")
    return "answerer" if unsupported and state.get("attempts", 0) < 2 else END


@lru_cache(maxsize=1)
def graph():
    g = StateGraph(State)
    g.add_node("planner", planner.run)
    g.add_node("graph_query", graph_query.run)
    g.add_node("retriever", retriever.run)
    g.add_node("answerer", answerer.run)
    g.add_node("verifier", verifier.run)
    g.add_edge(START, "planner")
    g.add_conditional_edges("planner", _after_plan, {"graph_query": "graph_query", "retriever": "retriever"})
    g.add_edge("graph_query", "retriever")
    g.add_edge("retriever", "answerer")
    g.add_conditional_edges("answerer", _after_answer, {"verifier": "verifier", END: END})
    g.add_conditional_edges("verifier", _after_verify, {"answerer": "answerer", END: END})
    return g.compile()


def stream(question: str, memory: dict | None = None):
    """Yield ('agent', (name, state_update)) after every step and ('custom', payload) for live tokens of the answer."""
    for mode, chunk in graph().stream({"question": question, "memory": memory or {}, "trace": []}, stream_mode=["updates", "custom"]):
        if mode == "custom":
            yield "custom", chunk
        else:
            for agent, update in chunk.items():
                yield "agent", (agent, update)


def ask(question: str, memory: dict | None = None) -> dict:
    final: dict = {"question": question, "memory": memory or {}}
    for kind, payload in stream(question, memory):
        if kind == "agent":
            final.update(payload[1])
    return final
