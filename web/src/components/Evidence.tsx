"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import { ROOM } from "@/lib/rooms";
import type { Citation, GraphData } from "@/lib/api";

function roomColor(graph: GraphData | null, paperId: number | null): string {
  const paper = graph?.papers.find((p) => p.id === paperId);
  return paper ? ROOM[paper.group].color : "var(--color-ink-3)";
}

/** One cell per paper of the collection: lit when the answer cites it. */
function Coverage({ graph, cited }: { graph: GraphData | null; cited: Set<number> }) {
  if (!graph) return null;
  return (
    <div className="px-5" role="img" aria-label={`${cited.size} of ${graph.papers.length} papers cited`}>
      <div className="grid gap-[3px]" style={{ gridTemplateColumns: `repeat(${graph.papers.length}, minmax(0, 1fr))` }}>
        {graph.papers.map((p, i) => (
          <motion.span key={p.id} title={`${p.id}. ${p.title}`} className="h-3.5 rounded-[2px]"
            initial={{ opacity: 0, scaleY: 0.3 }} animate={{ opacity: 1, scaleY: 1, background: cited.has(p.id) ? ROOM[p.group].color : "var(--color-line)" }}
            transition={{ delay: 0.15 + i * 0.012, duration: 0.35, ease: [0.16, 1, 0.3, 1] }} style={{ transformOrigin: "bottom" }} />
        ))}
      </div>
      <p className="mono mt-1.5 text-[10.5px] text-ink-3">{cited.size} of {graph.papers.length} papers cited</p>
    </div>
  );
}

export function Evidence({ citations, active, onSelect, graph, question }: {
  citations: Citation[]; active: string | null; onSelect: (id: string | null) => void; graph: GraphData | null; question: string;
}) {
  const refs = useRef<Record<string, HTMLElement | null>>({});
  useEffect(() => { if (active) refs.current[active]?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [active]);
  const cited = new Set(citations.flatMap((c) => (c.paper_id != null ? [c.paper_id] : [])));
  return (
    <section className="room flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Evidence for the answer">
      <div className="flex items-baseline justify-between gap-3 px-5 pt-4">
        <h2 className="display text-[15px]">Evidence</h2>
        <span className="label">{citations.length ? `${citations.length} passages` : "no query"}</span>
      </div>
      <div className="mt-3"><Coverage graph={graph} cited={cited} /></div>
      {question && <p className="mono mx-5 mt-3 truncate border-t border-line pt-3 text-[11.5px] text-ink-3" title={question}><span className="text-gold">&gt;</span> {question}</p>}
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {citations.length === 0 ? (
          <p className="px-2 text-[13px] leading-relaxed text-ink-3">Passages and graph facts behind an answer are listed here. Select a citation in the answer to open its source.</p>
        ) : (
          <ul className="grid gap-2">
            <AnimatePresence initial={false}>
              {citations.map((c, i) => {
                const color = roomColor(graph, c.paper_id);
                const open = active === c.id;
                return (
                  <motion.li key={c.id + c.passage.slice(0, 20)} ref={(el) => { refs.current[c.id] = el; }}
                    initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>
                    <button type="button" onClick={() => onSelect(open ? null : c.id)} aria-expanded={open}
                      className="block w-full rounded-lg border p-3 text-left transition-[border-color,background-color] duration-200 hover:bg-floor-2"
                      style={{ borderColor: open ? color : "var(--color-line)", background: open ? `color-mix(in oklch, ${color} 9%, var(--color-floor-2))` : undefined }}>
                      <span className="flex items-center gap-2">
                        <span className="tag" style={{ color, borderColor: `color-mix(in oklch, ${color} 55%, transparent)` }}>{c.id}</span>
                        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-ink">{c.paper ?? "Knowledge graph"}</span>
                        {c.year && <span className="mono text-[11px] text-ink-3">{c.year}</span>}
                      </span>
                      <span className={`mt-2 block text-[12.5px] leading-[1.55] text-ink-2 ${open ? "" : "line-clamp-3"}`}>{c.passage}</span>
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </section>
  );
}
