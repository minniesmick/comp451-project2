"""Build REPORT.docx and REPORT.pdf from REPORT.md (needs pandoc, python-docx, and Microsoft Word on macOS or LibreOffice for the PDF).

    python report/build_report.py
"""
from __future__ import annotations

import shutil
import subprocess
import tempfile
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

HERE = Path(__file__).resolve().parent
FONT = "Times New Roman"
SIZES = {"Normal": 11, "Body Text": 11, "First Paragraph": 11, "Compact": 10, "Title": 17, "Heading 1": 15, "Heading 2": 13,
         "Verbatim Char": 11, "Source Code": 10, "Block Text": 10.5, "Image Caption": 10, "Captioned Figure": 10}


def plain_font(st) -> None:
    """Times New Roman in black for every script, without the theme fonts and colours of the pandoc template."""
    st.font.name = FONT
    st.font.color.rgb = RGBColor(0, 0, 0)
    fonts = st.element.get_or_add_rPr().get_or_add_rFonts()
    for key in ("asciiTheme", "hAnsiTheme", "eastAsiaTheme", "cstheme"):
        fonts.attrib.pop(qn(f"w:{key}"), None)
    for key in ("ascii", "hAnsi", "eastAsia", "cs"):
        fonts.set(qn(f"w:{key}"), FONT)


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
        plain_font(st)
        if hasattr(st, "paragraph_format"):
            st.paragraph_format.space_after = Pt(4)
            st.paragraph_format.space_before = Pt(8 if name.startswith("Heading") else 0)
    for name in ("Title", "Heading 1", "Heading 2"):
        st = by_name.get(name.lower())
        if st is not None:
            st.font.bold = True
    for p in doc.paragraphs:
        if p.text.endswith(":"):
            p.paragraph_format.keep_with_next = True
        if p.style.name in ("Captioned Figure", "Image Caption"):
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p.paragraph_format.keep_with_next = p.style.name == "Captioned Figure"
        if p.style.name == "Block Text":
            p.paragraph_format.left_indent = p.paragraph_format.right_indent = Cm(0.5)
            p.paragraph_format.keep_together = True
    for table in doc.tables:
        borders = OxmlElement("w:tblBorders")
        for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
            el = OxmlElement(f"w:{edge}")
            el.set(qn("w:val"), "single"); el.set(qn("w:sz"), "4"); el.set(qn("w:color"), "000000")
            borders.append(el)
        table._tbl.tblPr.append(borders)
        for i, row in enumerate(table.rows):
            no_split = OxmlElement("w:cantSplit")
            row._tr.get_or_add_trPr().append(no_split)
            for cell in row.cells:
                for p in cell.paragraphs:
                    p.paragraph_format.space_after = Pt(0)
                    p.paragraph_format.keep_with_next = i < len(table.rows) - 1          # a table stays on one page
                    for run in p.runs:
                        run.font.size = Pt(10)
                        run.font.bold = True if i == 0 else run.font.bold


def to_pdf() -> bool:
    source, target = HERE / "REPORT.docx", HERE / "REPORT.pdf"
    if Path("/Applications/Microsoft Word.app").exists():
        # Word may only write inside its own folder without asking, so the conversion happens there
        work = Path.home() / "Library/Containers/com.microsoft.Word/Data/Documents/veritas-report"
        work.mkdir(parents=True, exist_ok=True)
        shutil.copy(source, work / "report.docx")
        script = f'''tell application "Microsoft Word"
            open POSIX file "{work / "report.docx"}"
            save as active document file name "{work / "report.pdf"}" file format format PDF
            close active document saving no
        end tell'''
        subprocess.run(["osascript", "-e", script], check=True, stdout=subprocess.DEVNULL, timeout=60)
        shutil.copy(work / "report.pdf", target)
        shutil.rmtree(work)
        return True
    office = shutil.which("soffice") or shutil.which("libreoffice")
    if office:
        subprocess.run([office, "--headless", "--convert-to", "pdf", "--outdir", str(HERE), str(source)], check=True, stdout=subprocess.DEVNULL)
    return bool(office)


def main() -> None:
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "raw.docx"
        subprocess.run(["pandoc", str(HERE / "REPORT.md"), "--resource-path", str(HERE), "-o", str(raw)], check=True)
        doc = Document(str(raw))
        style(doc)
        doc.save(str(HERE / "REPORT.docx"))
    print("written: REPORT.docx", "and REPORT.pdf" if to_pdf() else "(no Word or LibreOffice found: open the .docx and save it as PDF)")


if __name__ == "__main__":
    main()
