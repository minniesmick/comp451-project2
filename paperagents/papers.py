"""The fixed paper collection of the assignment: list, download, text extraction."""
from __future__ import annotations

import json
import re
import unicodedata

import httpx
from pypdf import PdfReader

from . import config


def load() -> list[dict]:
    return json.loads(config.PAPERS_JSON.read_text(encoding="utf-8"))


def pdf_path(paper: dict):
    return config.PDF_DIR / f"{paper['id']:02d}.pdf"


def text_path(paper: dict):
    return config.TEXT_DIR / f"{paper['id']:02d}.txt"


def download() -> None:
    """Download the 25 PDFs from ACL Anthology (open access). Skips files that already exist."""
    config.PDF_DIR.mkdir(parents=True, exist_ok=True)
    headers = {"User-Agent": "paperagents-course-project/1.0"}
    with httpx.Client(follow_redirects=True, timeout=60, headers=headers) as client:
        for paper in load():
            target = pdf_path(paper)
            if target.exists() and target.stat().st_size > 10_000:
                print(f"have  {paper['id']:02d} {paper['short']}")
                continue
            response = client.get(paper["url"])
            response.raise_for_status()
            if not response.content.startswith(b"%PDF"):
                raise RuntimeError(f"{paper['url']} did not return a PDF")
            target.write_bytes(response.content)
            print(f"saved {paper['id']:02d} {paper['short']} ({len(response.content) // 1024} KB)")


def _clean(page_text: str) -> str:
    page_text = unicodedata.normalize("NFKC", page_text)             # ligatures such as fi, full-width signs
    page_text = page_text.replace("­", "")                       # soft hyphen
    page_text = re.sub(r"(\w)-\n(\w)", r"\1\2", page_text)            # re-join words split at line end
    page_text = re.sub(r"[ \t]+", " ", page_text)
    return page_text.strip()


def extract_text() -> None:
    """Write one plain-text file per paper (pages separated by a form feed)."""
    config.TEXT_DIR.mkdir(parents=True, exist_ok=True)
    for paper in load():
        reader = PdfReader(str(pdf_path(paper)))
        pages = [_clean(page.extract_text() or "") for page in reader.pages]
        text_path(paper).write_text("\f".join(pages), encoding="utf-8")
        print(f"text  {paper['id']:02d} {paper['short']}: {len(pages)} pages, {sum(map(len, pages)):,} chars")


def _without_appendix(reference_text: str) -> str:
    """Cut an appendix that follows the reference list. It starts at 'Appendix ...' or at a heading such as 'A Datasets'.

    A reference title can also start a line with 'A ...', so the letter heading only counts without a full stop in it
    and right after a finished entry or a page number.
    """
    lines = reference_text.splitlines()
    previous = ""
    for i, line in enumerate(lines):
        line = line.strip()
        if re.match(r"Appendix\b", line) or (re.fullmatch(r"A [A-Z][^.]{3,60}", line) and re.search(r"(\.|^\d+)$", previous)):
            return "\n".join(lines[:i])
        previous = line or previous
    return reference_text


def split_references(full_text: str) -> tuple[str, str]:
    """Return (body, references). The references start at the last 'References' heading and end before an appendix."""
    matches = list(re.finditer(r"^\s*(?:\d+\.?\s*)?(References|REFERENCES|Bibliography|Bibliographical References)\s*$", full_text, re.M))
    if not matches:
        return full_text, ""
    start = matches[-1].start()
    return full_text[:start], _without_appendix(full_text[start:])
