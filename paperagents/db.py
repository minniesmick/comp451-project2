"""Neo4j access."""
from __future__ import annotations

from functools import lru_cache

from neo4j import GraphDatabase

from . import config


@lru_cache(maxsize=1)
def driver():
    return GraphDatabase.driver(config.NEO4J_URI, auth=(config.NEO4J_USER, config.NEO4J_PASSWORD),
                                notifications_min_severity="OFF")


def run(query: str, **params) -> list[dict]:
    with driver().session() as session:
        return [record.data() for record in session.run(query, **params)]


def wait_until_ready(timeout: int = 120) -> None:
    import time

    deadline = time.time() + timeout
    while True:
        try:
            driver().verify_connectivity()
            return
        except Exception as error:  # noqa: BLE001 - any connection problem means "not yet"
            if time.time() > deadline:
                raise RuntimeError(f"Neo4j not reachable at {config.NEO4J_URI}: {error}") from error
            time.sleep(2)
