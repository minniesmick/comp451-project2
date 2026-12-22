import type { ReactNode } from "react";
import { groupOf } from "./lib/collection";
import type { Paper } from "./types";

export const secs = (n: number) => (n < 1 ? `${Math.round(n * 1000)}ms` : `${n.toFixed(n < 10 ? 2 : 1)}s`);
export const percent = (n: number) => `${Math.round(n * 100)}%`;

export function Dot({ color }: { color: string }) {
  return <i className="dot" style={{ background: color }} />;
}

export function GroupLabel({ paper }: { paper?: Paper }) {
  const g = groupOf(paper);
  return <span className="group"><Dot color={g.color} />{g.short}</span>;
}

/** Bold text and [E1] citation tags inside one line of an answer. */
function inline(text: string, cite: (id: string) => ReactNode): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[E\d+\])/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const tag = /^\[(E\d+)\]$/.exec(part);
    return tag ? <span key={i}>{cite(tag[1])}</span> : part;
  });
}

/** The answers use paragraphs, numbered and bulleted lists; nothing else is rendered. */
export function AnswerText({ text, cite, caret }: { text: string; cite: (id: string) => ReactNode; caret?: boolean }) {
  const blocks: { kind: "p" | "ol" | "ul"; lines: string[] }[] = [];
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    const kind = /^\s*\d+\.\s/.test(line) ? "ol" : /^\s*[-*]\s/.test(line) ? "ul" : "p";
    const clean = line.replace(/^\s*(\d+\.|[-*])\s+/, "");
    const last = blocks[blocks.length - 1];
    if (kind !== "p" && last?.kind === kind) last.lines.push(clean);
    else blocks.push({ kind, lines: [clean] });
  }
  const tail = caret ? <span className="caret" /> : null;
  return (
    <div className="answer">
      {blocks.map((block, i) => {
        const end = i === blocks.length - 1;
        if (block.kind === "p") return <p key={i}>{inline(block.lines[0], cite)}{end && tail}</p>;
        const List = block.kind;
        return <List key={i}>{block.lines.map((l, j) => <li key={j}>{inline(l, cite)}{end && j === block.lines.length - 1 && tail}</li>)}</List>;
      })}
    </div>
  );
}
