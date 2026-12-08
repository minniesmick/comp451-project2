"""python -m paperagents doctor: tells what is missing and how to fix it."""
from __future__ import annotations

from . import config, db, llm, papers


def _check(name: str, test, fix: str) -> bool:
    try:
        detail = test()
        print(f"ok    {name}" + (f": {detail}" if detail else ""))
        return True
    except Exception as error:  # noqa: BLE001
        print(f"FAIL  {name}: {str(error)[:100]}\n      fix: {fix}")
        return False


def run() -> None:
    results = [
        _check("PDFs", lambda: f"{sum(papers.pdf_path(p).exists() for p in papers.load())}/25", "python -m paperagents download"),
        _check("Neo4j", lambda: db.driver().verify_connectivity() or config.NEO4J_URI, "docker compose up -d"),
    ]

    def models():
        names = {m.model for m in llm.client().list().models}
        missing = [m for m in (config.LLM_MODEL, config.EMBED_MODEL) if not any(n == m or n.startswith(m + ":") for n in names)]
        if missing:
            raise RuntimeError("missing " + ", ".join(missing))
        return f"{config.LLM_MODEL}, {config.EMBED_MODEL}"

    results.append(_check("Ollama models", models, f"ollama pull {config.LLM_MODEL} && ollama pull {config.EMBED_MODEL}"))

    def graph():
        rows = db.run("MATCH (p:Paper) WITH count(p) AS papers MATCH (c:Chunk) RETURN papers, count(c) AS chunks")
        if not rows or not rows[0]["chunks"]:
            raise RuntimeError("graph is empty")
        return f"{rows[0]['papers']} papers, {rows[0]['chunks']} chunks"

    results.append(_check("Knowledge graph", graph, "python -m paperagents load   (ready-made graph) or: python -m paperagents build"))
    print("\nall good" if all(results) else "\nsome checks failed")
