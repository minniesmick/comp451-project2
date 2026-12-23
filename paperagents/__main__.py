"""Command line: python -m paperagents <command>"""
from __future__ import annotations

import argparse
import sys

from . import config, papers


def main() -> None:
    for stream in (sys.stdout, sys.stderr):          # same output on Windows consoles as on macOS and Linux
        stream.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(prog="paperagents", description=__doc__)
    sub = parser.add_subparsers(dest="cmd", required=True)
    sub.add_parser("download", help="download the 25 PDFs and extract their text")
    sub.add_parser("citations", help="print citation statistics (no database needed)")
    sub.add_parser("build", help="build the knowledge graph in Neo4j (needs Docker and Ollama)")
    sub.add_parser("refresh", help="redo citations and the check of copied example names on the existing graph (no LLM needed)")
    sub.add_parser("export", help="write the graph to export/graph.jsonl")
    sub.add_parser("load", help="load export/graph.jsonl into an empty Neo4j (no LLM needed)")
    sub.add_parser("doctor", help="check Neo4j, Ollama and the models")
    sub.add_parser("selftest", help="quick checks of the graph and the agent wiring (Neo4j only, no LLM)")
    sub.add_parser("demo-record", help="answer the demo questions for real and store them for replay")
    sub.add_parser("evaluate", help="run the 20 evaluation questions and write eval/RESULTS.md")
    ask = sub.add_parser("ask", help="ask one question in the terminal")
    ask.add_argument("question")
    serve = sub.add_parser("serve", help="start the web interface")
    serve.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    if args.cmd == "download":
        papers.download()
        papers.extract_text()
    elif args.cmd == "citations":
        from . import citations

        result = citations.extract(papers.load())
        total = sum(len(v) for v in result["entries"].values())
        print(f"{total} reference entries, {len(result['edges'])} citations inside the collection")
        for src, dst in result["edges"]:
            print(f"  {src:02d} -> {dst:02d}")
    elif args.cmd == "doctor":
        from . import doctor

        doctor.run()
    elif args.cmd == "selftest":
        from . import selftest

        selftest.run()
    elif args.cmd == "demo-record":
        from . import demo

        demo.record()
    elif args.cmd == "evaluate":
        from . import evaluate

        evaluate.run()
    elif args.cmd == "build":
        from . import kg

        kg.build()
    elif args.cmd == "refresh":
        from . import kg

        kg.refresh()
    elif args.cmd == "export":
        from . import kg

        kg.export_graph()
    elif args.cmd == "load":
        from . import kg

        kg.load_graph()
    elif args.cmd == "ask":
        from .agents import workflow

        result = workflow.ask(args.question)
        print(result["answer"])
        for step in result.get("trace", []):
            print(f"  [{step['agent']}] {step['note']} ({step['seconds']} s)")
    elif args.cmd == "serve":
        import uvicorn

        uvicorn.run("paperagents.server:app", host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()
