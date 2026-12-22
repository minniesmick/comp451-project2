"""Web interface and API. Start with: python -m paperagents serve"""
from __future__ import annotations

import json
import threading
from collections.abc import Iterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import config, db, demo, insights, llm
from .agents import tools, workflow


@asynccontextmanager
async def lifespan(_: FastAPI):
    threading.Thread(target=llm.warm_up, daemon=True).start()
    yield


app = FastAPI(title="Paper agents", lifespan=lifespan)


class Ask(BaseModel):
    question: str
    memory: dict | None = None
    replay: bool = False          # play the stored answer of a demo question instead of asking the models


@app.get("/api/status")
def status() -> dict:
    out: dict = {"neo4j": False, "ollama": False, "llm": config.LLM_MODEL, "embedder": config.EMBED_MODEL}
    try:
        out["neo4j"] = True
        out.update(tools.counts())
    except Exception as error:  # noqa: BLE001
        out["neo4j"] = False
        out["error"] = str(error)[:120]
    try:
        out["ollama"] = bool(llm.client().list())
    except Exception:  # noqa: BLE001
        out["ollama"] = False
    return out


@app.get("/api/papers")
def papers_list() -> list[dict]:
    return tools.all_papers()


@app.get("/api/graph")
def citation_graph() -> dict:
    """Papers and the citations between them, for the server hall."""
    links = db.run("MATCH (a:Paper)-[:CITES]->(b:Paper) RETURN a.id AS s, b.id AS t")
    return {"papers": tools.all_papers(), "links": links}


@app.get("/api/insights")
def collection_insights() -> dict:
    """Collection figures, evaluation results and recorded agent timings."""
    return insights.collect()


@app.get("/api/paper/{paper_id}")
def paper_detail(paper_id: int) -> dict:
    return {"paper": tools.paper(paper_id), "cites": tools.cites_in_collection(paper_id), "cited_by": tools.cited_by(paper_id)}


@app.get("/api/paper/{paper_id}/graph")
def paper_graph(paper_id: int) -> dict:
    """The entities and relations the knowledge graph holds for one paper."""
    if not tools.paper(paper_id):
        raise HTTPException(404, "unknown paper")
    return tools.paper_subgraph(paper_id)


@app.get("/api/entity/papers")
def entity_papers(id: str) -> list[dict]:
    """Papers that mention one entity of the knowledge graph."""
    return tools.entity_papers(id)


@app.get("/api/demo")
def demo_info() -> dict:
    stored = demo.load()
    return {"questions": demo.DEMO_QUESTIONS, "cached": all(q in stored for q in demo.DEMO_QUESTIONS)}


def stream_events(question: str, memory: dict | None) -> Iterator[dict]:
    """Everything that happens for one question: step per agent, live tokens, then the answer with its trace."""
    trace = db.start_trace()
    final: dict = {}
    steps: list[dict] = []
    try:
        for kind, payload in workflow.stream(question, memory):
            if kind == "custom":
                yield {"event": "reset"} if payload.get("reset") else {"event": "token", "text": payload.get("token", "")}
                continue
            agent, update = payload
            final.update(update)
            step = update["trace"][-1]
            steps.append({"agent": agent, "note": step["note"], "seconds": step["seconds"]})
            yield {"event": "step", "agent": agent, "note": step["note"], "seconds": step["seconds"],
                   "plan": update.get("plan"), "verification": update.get("verification")}
        yield {"event": "answer", "answer": final.get("answer", ""), "citations": final.get("citations", []),
               "items": final.get("items", []), "memory": final.get("memory", {}), "table": final.get("table"),
               "verification": final.get("verification"), "plan": final.get("plan"), "graph_query": final.get("graph_query"),
               "under_the_hood": {"steps": steps, "calls": trace}}
    except Exception as error:  # noqa: BLE001 - show the problem in the interface instead of a dead stream
        yield {"event": "error", "message": f"{type(error).__name__}: {str(error)[:200]}"}


def _line(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False) + "\n"


@app.post("/api/ask")
def ask(body: Ask):
    """Newline-delimited JSON events: step, token, reset, answer, error."""
    if body.replay:
        if body.question not in demo.load():
            raise HTTPException(404, "no stored answer for this question")
        return StreamingResponse((_line(e) for e in demo.replay(body.question)), media_type="application/x-ndjson")
    return StreamingResponse((_line(e) for e in stream_events(body.question, body.memory)), media_type="application/x-ndjson")


_WEB = config.ROOT / "web" / "out"
if _WEB.exists():
    app.mount("/", StaticFiles(directory=str(_WEB), html=True), name="web")
