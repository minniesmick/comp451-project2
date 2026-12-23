"""Draw the two diagrams of the report: python report/figures.py (needs matplotlib)."""
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

OUT = Path(__file__).resolve().parent / "figures"
INK, LINE = "#1f2933", "#52606d"
BLUE, AMBER, GREEN, GREY = "#dbe9f6", "#fbe6cc", "#dcefdc", "#eceff1"
plt.rcParams["font.family"] = "Times New Roman"


def box(ax, x, y, w, h, title, sub="", fill=BLUE, size=9):
    ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h, boxstyle="round,pad=0,rounding_size=0.08", fc=fill, ec=LINE, lw=1))
    ax.text(x, y + (0.17 if sub else 0), title, ha="center", va="center", fontsize=size, weight="bold", color=INK)
    if sub:
        ax.text(x, y - 0.17, sub, ha="center", va="center", fontsize=size - 2, color=INK)


def arrow(ax, a, b, text="", at=None, dashed=False, rad=0.0, both=False, size=7.5):
    ax.add_patch(FancyArrowPatch(a, b, arrowstyle="<|-|>" if both else "-|>", mutation_scale=10, lw=1.1, color=LINE, shrinkA=0, shrinkB=0,
                                 linestyle="--" if dashed else "-", connectionstyle=f"arc3,rad={rad}"))
    if text:
        x, y = at or ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        ax.text(x, y, text, ha="center", va="center", fontsize=size, color=INK, bbox=dict(fc="white", ec="none", pad=1))


def canvas(w, h):
    fig, ax = plt.subplots(figsize=(w, h))
    ax.set_xlim(0, w); ax.set_ylim(0, h); ax.axis("off")
    fig.subplots_adjust(0, 0, 1, 1)
    return fig, ax


def architecture():
    fig, ax = canvas(10, 3.7)
    y = 2.55
    ax.text(0.45, y, "Question", ha="center", va="center", fontsize=9, color=INK)
    box(ax, 1.95, y, 1.5, 0.75, "1 Planner", "intent, subtasks")
    box(ax, 4.45, y, 1.6, 0.75, "2 Retriever", "text + graph")
    box(ax, 6.75, y, 1.5, 0.75, "3 Answerer", "cited answer")
    box(ax, 8.95, y, 1.5, 0.75, "4 Verifier", "sentence check")
    box(ax, 3.2, 1.35, 1.6, 0.65, "5 Graph query", "text to Cypher")
    arrow(ax, (0.85, y), (1.2, y)); arrow(ax, (2.7, y), (3.65, y)); arrow(ax, (5.25, y), (6.0, y), "evidence", (5.62, y + 0.22))
    arrow(ax, (7.5, y), (8.2, y))
    arrow(ax, (2.15, y - 0.375), (2.75, 1.675)); arrow(ax, (3.65, 1.675), (4.2, y - 0.375))
    ax.text(1.72, 1.8, "counting and\nranking questions", ha="center", va="center", fontsize=7.5, color=INK)
    arrow(ax, (8.95, y + 0.375), (6.75, y + 0.375), "unsupported sentences: one retry", (7.85, y + 0.93), dashed=True, rad=0.28)
    arrow(ax, (8.95, y - 0.375), (8.95, 1.55)); ax.text(8.95, 1.35, "Answer with citations", ha="center", va="center", fontsize=9, color=INK)
    box(ax, 5.0, 0.4, 5.2, 0.55, "Neo4j knowledge graph + passage embeddings", fill=GREEN)
    arrow(ax, (3.2, 1.025), (3.2, 0.675), both=True); arrow(ax, (4.75, y - 0.375), (4.75, 0.675), both=True)
    ax.text(6.75, 1.35, "All agents read and write\none shared LangGraph state", ha="center", va="center", fontsize=8, color=INK,
            bbox=dict(boxstyle="round,pad=0.35", fc=AMBER, ec=LINE, lw=0.8))
    fig.savefig(OUT / "architecture.png", dpi=220); plt.close(fig)


def schema():
    fig, ax = canvas(10, 4.1)
    box(ax, 1.0, 2.05, 1.3, 0.6, "Paper", fill=GREEN); box(ax, 1.0, 0.5, 1.3, 0.55, "Reference", fill=GREEN); box(ax, 3.4, 0.5, 1.3, 0.55, "Chunk", fill=GREY)
    box(ax, 5.1, 2.05, 2.1, 0.75, "ModelArchitecture", "or ResearchMethod")
    box(ax, 8.9, 3.6, 1.8, 0.55, "ResearchTask"); box(ax, 8.9, 2.55, 1.8, 0.55, "ResearchLimitation", size=8.5)
    box(ax, 8.9, 1.5, 1.8, 0.55, "Dataset"); box(ax, 6.35, 0.5, 1.9, 0.55, "ExperimentalResult", fill=AMBER, size=8.5); box(ax, 8.9, 0.5, 1.8, 0.55, "EvaluationMetric", size=8.5)
    arrow(ax, (0.6, 2.35), (1.4, 2.35), rad=-1.5); ax.text(1.0, 3.12, "CITES", ha="center", fontsize=7.5, color=INK)
    arrow(ax, (0.7, 1.75), (0.7, 0.775), "HAS_REFERENCE", (0.68, 1.42)); arrow(ax, (1.3, 0.775), (1.3, 1.75), "IS_PAPER", (1.3, 1.08))
    arrow(ax, (1.65, 1.8), (3.0, 0.775), "HAS_CHUNK", (2.42, 1.25))
    arrow(ax, (1.65, 2.1), (4.05, 2.1), "MENTIONS\n(every concept)", (2.85, 2.1))
    arrow(ax, (4.7, 1.675), (3.75, 0.775), "FROM_CHUNK\n(every concept)", (4.08, 1.2))
    arrow(ax, (4.7, 2.425), (5.5, 2.425), rad=-1.5); ax.text(5.1, 3.22, "BASED_ON, OUTPERFORMS", ha="center", fontsize=7.5, color=INK)
    arrow(ax, (6.15, 2.35), (8.0, 3.5), "APPLIED_TO", (7.1, 2.94)); arrow(ax, (6.15, 2.1), (8.0, 2.5), "HAS_LIMITATION", (7.15, 2.31))
    arrow(ax, (6.15, 1.95), (8.0, 1.6), "EVALUATED_ON", (7.15, 1.76))
    arrow(ax, (6.0, 0.775), (5.4, 1.675), "ACHIEVED_BY", (5.72, 1.15)); arrow(ax, (6.9, 0.775), (8.0, 1.35), "ON_DATASET", (7.4, 1.06))
    arrow(ax, (7.3, 0.5), (8.0, 0.5)); ax.text(7.65, 0.13, "MEASURED_BY", ha="center", fontsize=7.5, color=INK)
    fig.savefig(OUT / "schema.png", dpi=220); plt.close(fig)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    architecture(); schema()
