"""Local LLM and embedding model through Ollama."""
from __future__ import annotations

import json
import re

import ollama

from . import config


@__import__("functools").lru_cache(maxsize=1)
def client() -> ollama.Client:
    return ollama.Client(host=config.OLLAMA_HOST)


def chat(system: str, user: str, *, json_mode: bool = False, temperature: float = 0.1, max_tokens: int = 900) -> str:
    """One chat turn. Thinking output of reasoning models is removed."""
    response = client().chat(
        model=config.LLM_MODEL,
        messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
        format="json" if json_mode else None,
        options={"temperature": temperature, "num_ctx": 8192, "num_predict": max_tokens},   # a cap stops a model that loops in JSON mode
        think=False,
    )
    text = response["message"]["content"]
    return re.sub(r"<think>.*?</think>", "", text, flags=re.S).strip()


def chat_json(system: str, user: str) -> dict:
    text = chat(system, user, json_mode=True)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, re.S)
        return json.loads(match.group(0)) if match else {}


def embed(texts: list[str]) -> list[list[float]]:
    return client().embed(model=config.EMBED_MODEL, input=texts)["embeddings"]
