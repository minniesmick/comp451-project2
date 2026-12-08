"""Local LLM and embedding model through Ollama."""
from __future__ import annotations

import json
import re
import time
from collections.abc import Iterator
from functools import lru_cache

import ollama

from . import config, db

KEEP_ALIVE = "30m"          # keep both models in GPU memory between questions


@lru_cache(maxsize=1)
def client() -> ollama.Client:
    return ollama.Client(host=config.OLLAMA_HOST)


def _messages(system: str, user: str) -> list[dict]:
    return [{"role": "system", "content": system}, {"role": "user", "content": user}]


def chat(system: str, user: str, *, json_mode: bool = False, temperature: float = 0.1, max_tokens: int = 900) -> str:
    """One chat turn. Thinking output of reasoning models is removed."""
    started = time.perf_counter()
    response = client().chat(
        model=config.LLM_MODEL,
        messages=_messages(system, user),
        format="json" if json_mode else None,
        options={"temperature": temperature, "num_ctx": 8192, "num_predict": max_tokens},   # a cap stops a model that loops in JSON mode
        think=False,
        keep_alive=KEEP_ALIVE,
    )
    text = re.sub(r"<think>.*?</think>", "", response["message"]["content"], flags=re.S).strip()
    db.note("llm", model=config.LLM_MODEL, json=json_mode, tokens=response.get("eval_count"), ms=round((time.perf_counter() - started) * 1000))
    return text


def chat_stream(system: str, user: str, *, temperature: float = 0.2, max_tokens: int = 900) -> Iterator[str]:
    """The same chat turn, yielding pieces of the answer as the model writes them."""
    started = time.perf_counter()
    count = 0
    for chunk in client().chat(
        model=config.LLM_MODEL, messages=_messages(system, user), stream=True, think=False, keep_alive=KEEP_ALIVE,
        options={"temperature": temperature, "num_ctx": 8192, "num_predict": max_tokens},
    ):
        piece = chunk["message"]["content"]
        if piece:
            count += 1
            yield piece
    db.note("llm", model=config.LLM_MODEL, json=False, tokens=count, ms=round((time.perf_counter() - started) * 1000), streamed=True)


def chat_json(system: str, user: str) -> dict:
    text = chat(system, user, json_mode=True)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, re.S)
        return json.loads(match.group(0)) if match else {}


def embed(texts: list[str]) -> list[list[float]]:
    return client().embed(model=config.EMBED_MODEL, input=texts, keep_alive=KEEP_ALIVE)["embeddings"]


def warm_up() -> None:
    """Load both models into memory so the first question does not wait for them."""
    try:
        embed(["warm up"])
        chat("Reply with OK.", "OK?", max_tokens=4)
    except Exception:  # noqa: BLE001 - warming up is a convenience, never a reason to stop the server
        pass
