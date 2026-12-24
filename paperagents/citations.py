"""Citation extraction from the reference lists of the PDFs. Deterministic, no LLM.

For every paper we split its reference section into entries. An entry is matched to a paper of the
collection when its normalised text contains that paper's normalised title (fuzzy, to survive PDF line breaks).
"""
from __future__ import annotations

import re

from rapidfuzz import fuzz

from . import papers

YEAR = re.compile(r"\b(19[89]\d|20[0-2]\d)[a-z]?\b")
YEAR_DOT_END = re.compile(r"\b(?:19|20)\d\d[a-z]?\.$")
TITLE_AFTER_YEAR = re.compile(r"\b(?:19|20)\d\d[a-z]?[.,)]\s+(.+?)(?:\.\s|\?\s|$)")
NUMBERED = re.compile(r"^(\[\d+\]|\d{1,3}\.)\s+\S")
CAPITAL = re.compile(r"^[A-ZÀ-Ý]")
NOT_AN_ENTRY_START = re.compile(r"^(In|Proceedings|Association|Volume)\b")


def norm(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "", text.lower())


def split_entries(reference_text: str) -> list[str]:
    """Split a reference section into single entries.

    Numbered styles start an entry with '[12]' or '12.'. Author-year styles (ACL) wrap author lists over several
    lines, so a new entry starts on a capitalised line that follows a line ending in '.' once the entry above already
    holds its year and its title. Wrapped lines are glued to the entry above.
    """
    lines = [ln.strip() for ln in reference_text.splitlines()]
    lines = [ln for ln in lines if ln and not re.fullmatch(r"\d{1,3}", ln)]
    if lines and re.match(r"(?i)^(\d+\.?\s*)?(references|bibliography|bibliographical references)$", lines[0]):
        lines = lines[1:]
    entries: list[str] = []
    for line in lines:
        previous = entries[-1].rstrip() if entries else ""
        named = (
            bool(entries)
            and previous.endswith((".", ")"))
            and bool(YEAR.search(previous))
            and not YEAR_DOT_END.search(previous)          # the year ends the line: the title is on the next line
            and bool(CAPITAL.match(line))
            and not NOT_AN_ENTRY_START.match(line)
        )
        if not entries or NUMBERED.match(line) or named:
            entries.append(line)
        else:
            entries[-1] += " " + line
    return [e for e in entries if len(e) > 25]


def entry_year(entry: str) -> int | None:
    match = YEAR.search(entry)
    return int(match.group(0)[:4]) if match else None


def entry_title(entry: str) -> str:
    """Best-effort title of an entry (author-year style: the sentence right after the year)."""
    match = TITLE_AFTER_YEAR.search(entry)
    return (match.group(1) if match else entry).strip(" .")[:300]


def extract(all_papers: list[dict]) -> dict:
    """Return {'entries': {paper_id: [ {raw, title, year, cites: paper_id|None} ]}, 'edges': [(from_id, to_id)]}."""
    titles = {p["id"]: norm(p["title"]) for p in all_papers}
    entries_by_paper: dict[int, list[dict]] = {}
    edges: set[tuple[int, int]] = set()
    for paper in all_papers:
        full_text = papers.text_path(paper).read_text(encoding="utf-8")
        _, reference_text = papers.split_references(full_text)
        parsed = []
        for raw in split_entries(reference_text):
            entry_norm = norm(raw)
            cited = None
            for other_id, other_title in titles.items():
                if other_id == paper["id"]:
                    continue
                if other_title in entry_norm or fuzz.partial_ratio(other_title, entry_norm) >= 94:
                    cited = other_id
                    edges.add((paper["id"], other_id))
                    break
            parsed.append({"raw": raw, "title": entry_title(raw), "year": entry_year(raw), "cites": cited})
        entries_by_paper[paper["id"]] = parsed
    return {"entries": entries_by_paper, "edges": sorted(edges)}
