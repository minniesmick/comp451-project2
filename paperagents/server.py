"""Web interface and API. Start with: python -m paperagents serve"""
from __future__ import annotations

import json

from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import config, db, llm
from .agents import tools, workflow

app = FastAPI(title="Paper agents")


class Ask(BaseModel):
    question: str
    memory: dict | None = None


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
    """Papers and the citations between them, for the constellation view."""
    links = db.run("MATCH (a:Paper)-[:CITES]->(b:Paper) RETURN a.id AS s, b.id AS t")
    return {"papers": tools.all_papers(), "links": links}


@app.get("/api/paper/{paper_id}")
def paper_detail(paper_id: int) -> dict:
    return {"paper": tools.paper(paper_id), "cites": tools.cites_in_collection(paper_id), "cited_by": tools.cited_by(paper_id)}


def _line(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False) + "\n"


@app.post("/api/ask")
def ask(body: Ask):
    """Newline-delimited JSON: one 'step' event per finished agent, then one 'answer' event."""

    def events():
        final: dict = {}
        try:
            for agent, update in workflow.stream(body.question, body.memory):
                final.update(update)
                step = update["trace"][-1]
                yield _line({"event": "step", "agent": agent, "note": step["note"], "seconds": step["seconds"],
                             "plan": update.get("plan"), "verification": update.get("verification")})
            yield _line({"event": "answer", "answer": final.get("answer", ""), "citations": final.get("citations", []),
                         "items": final.get("items", []), "memory": final.get("memory", {}),
                         "verification": final.get("verification"), "plan": final.get("plan")})
        except Exception as error:  # noqa: BLE001 - show the problem in the interface instead of a dead stream
            yield _line({"event": "error", "message": f"{type(error).__name__}: {str(error)[:200]}"})

    return StreamingResponse(events(), media_type="application/x-ndjson")


_WEB = config.ROOT / "web" / "out"
if _WEB.exists():
    app.mount("/", StaticFiles(directory=str(_WEB), html=True), name="web")
