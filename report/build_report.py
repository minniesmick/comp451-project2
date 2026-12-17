"""Build REPORT.docx and REPORT.pdf from REPORT.md (needs pandoc, LibreOffice and python-docx).

    python report/build_report.py
"""
from __future__ import annotations

import shutil
import subprocess
import tempfile
from pathlib import Path

from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

HERE = Path(__file__).resolve().parent
SIZES = {"Normal": 10, "Body Text": 10, "First Paragraph": 10, "Compact": 9.5, "Title": 17, "Heading 1": 14, "Heading 2": 12,
         "Verbatim Char": 8.5, "Source Code": 7.5}


def style(doc: Document) -> None:
    for section in doc.sections:
        section.left_margin = section.right_margin = Cm(2.0)
        section.top_margin = section.bottom_margin = Cm(1.8)
    by_name = {s.name.lower(): s for s in doc.styles}
    for name, size in SIZES.items():
        st = by_name.get(name.lower())
        if st is None:
            continue
        st.font.size = Pt(size)
        if name not in ("Verbatim Char", "Source Code"):
            st.font.name = "Calibri"
        if hasattr(st, "paragraph_format"):
            st.paragraph_format.space_after = Pt(4)
            st.paragraph_format.space_before = Pt(8 if name.startswith("Heading") else 0)
    for table in doc.tables:
        borders = OxmlElement("w:tblBorders")
        for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
            el = OxmlElement(f"w:{edge}")
            el.set(qn("w:val"), "single"); el.set(qn("w:sz"), "4"); el.set(qn("w:color"), "A0A0A0")
            borders.append(el)
        table._tbl.tblPr.append(borders)
        for i, row in enumerate(table.rows):
            for cell in row.cells:
                for p in cell.paragraphs:
                    p.paragraph_format.space_after = Pt(0)
                    for run in p.runs:
                        run.font.size = Pt(8.5)
                        run.font.bold = True if i == 0 else run.font.bold


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "raw.docx"
        subprocess.run(["pandoc", str(HERE / "REPORT.md"), "-o", str(raw)], check=True)
        doc = Document(str(raw))
        style(doc)
        doc.save(str(HERE / "REPORT.docx"))
        office = shutil.which("soffice") or shutil.which("libreoffice")
        if office:
            subprocess.run([office, "--headless", "--convert-to", "pdf", "--outdir", str(HERE), str(HERE / "REPORT.docx")], check=True,
                           stdout=subprocess.DEVNULL)
    print("written:", HERE / "REPORT.docx", "and REPORT.pdf" if office else "(no LibreOffice: open the .docx and save as PDF)")


if __name__ == "__main__":
    main()
