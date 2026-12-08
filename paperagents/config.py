"""Settings. Everything comes from environment variables (or a .env file) with working defaults.

All paths are relative to the repository root, so the project runs the same on Windows, macOS and Linux.
"""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

try:
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env")
except ImportError:  # python-dotenv is optional at import time
    pass


def _env(name: str, default: str) -> str:
    return os.environ.get(name, default)


NEO4J_URI = _env("NEO4J_URI", "bolt://localhost:7687")
NEO4J_USER = _env("NEO4J_USER", "neo4j")
NEO4J_PASSWORD = _env("NEO4J_PASSWORD", "paperagents")

OLLAMA_HOST = _env("OLLAMA_HOST", "http://localhost:11434")
LLM_MODEL = _env("LLM_MODEL", "qwen3:8b")
EMBED_MODEL = _env("EMBED_MODEL", "nomic-embed-text")
EMBED_DIM = int(_env("EMBED_DIM", "768"))

DATA = ROOT / "data"                      # git-ignored: PDFs, extracted text, Neo4j files
PAPERS_JSON = ROOT / "papers.json"
PDF_DIR = DATA / "papers"
TEXT_DIR = DATA / "text"
EXPORT_DIR = ROOT / "export"              # committed: ready-made graph, so nobody has to rebuild it

CHUNK_SIZE = 2000
CHUNK_OVERLAP = 200
VECTOR_INDEX = "chunk_embeddings"
FULLTEXT_INDEX = "chunk_text"
