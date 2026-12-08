"""The LangGraph workflow: planner -> retriever -> answerer -> verifier (-> answerer again when claims are unsupported)."""
from __future__ import annotations

from functools import lru_cache

from langgraph.graph import END, START, StateGraph

from . import answerer, planner, retriever, tools, verifier
from .state import State


def _after_answer(state: State) -> str:
    return "verifier" if "verifier" in state["plan"]["agents"] else END


def _after_verify(state: State) -> str:
    unsupported = state.get("verification", {}).get("unsupported")
    return "answerer" if unsupported and state.get("attempts", 0) < 2 else END


@lru_cache(maxsize=1)
def graph():
    g = StateGraph(State)
    g.add_node("planner", planner.run)
    g.add_node("retriever", retriever.run)
    g.add_node("answerer", answerer.run)
    g.add_node("verifier", verifier.run)
    g.add_edge(START, "planner")
    g.add_edge("planner", "retriever")
    g.add_edge("retriever", "answerer")
    g.add_conditional_edges("answerer", _after_answer, {"verifier": "verifier", END: END})
    g.add_conditional_edges("verifier", _after_verify, {"answerer": "answerer", END: END})
    return g.compile()


def stream(question: str, memory: dict | None = None):
    """Yield (agent, state_update) after every step, so the interface can show the agents working."""
    for event in graph().stream({"question": question, "memory": memory or {}, "trace": []}, stream_mode="updates"):
        for agent, update in event.items():
            yield agent, update


def ask(question: str, memory: dict | None = None) -> dict:
    final: dict = {"question": question, "memory": memory or {}}
    for _, update in stream(question, memory):
        final.update(update)
    return final



