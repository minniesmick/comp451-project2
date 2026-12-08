"""Neo4j access, with an optional trace of what ran (shown in the interface under the hood)."""
from __future__ import annotations

import time
from functools import lru_cache

from neo4j import GraphDatabase

from . import config

# One question is traced at a time (this is a single-user tool): a plain list, filled by every query and model call.
_trace: list[dict] | None = None


def start_trace() -> list[dict]:
    global _trace
    _trace = []
    return _trace


def note(kind: str, **data) -> None:
    if _trace is not None:
        _trace.append({"kind": kind, **data})


@lru_cache(maxsize=1)
def driver():
    return GraphDatabase.driver(config.NEO4J_URI, auth=(config.NEO4J_USER, config.NEO4J_PASSWORD),
                                notifications_min_severity="OFF")


def run(query: str, **params) -> list[dict]:
    started = time.perf_counter()
    with driver().session() as session:
        rows = [record.data() for record in session.run(query, **params)]
    note("cypher", query=" ".join(query.split())[:600], rows=len(rows), ms=round((time.perf_counter() - started) * 1000))
    return rows


def wait_until_ready(timeout: int = 120) -> None:
    deadline = time.time() + timeout
    while True:
        try:
            driver().verify_connectivity()
            return
        except Exception as error:  # noqa: BLE001 - any connection problem means "not yet"
            if time.time() > deadline:
                raise RuntimeError(f"Neo4j not reachable at {config.NEO4J_URI}: {error}") from error
            time.sleep(2)
