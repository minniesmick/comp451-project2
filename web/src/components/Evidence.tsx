"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef } from "react";
import type { Citation } from "@/lib/api";

export function Evidence({ citations, active, onSelect }: { citations: Citation[]; active: string | null; onSelect: (id: string | null) => void }) {
  const refs = useRef<Record<string, HTMLElement | null>>({});
  useEffect(() => {
    if (active) refs.current[active]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);
  return (
    <section className="panel flex min-h-0 flex-1 flex-col" aria-label="Evidence for the answer">
      <h2 className="label px-4 pt-3.5">Evidence · passages behind the answer</h2>
      <div className="mt-3 min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        {citations.length === 0 ? (
          <p className="px-1 text-[13.5px] text-ink-3">Every cited sentence in an answer links to its passage here.</p>
        ) : (
          <ul className="grid gap-2.5">
            <AnimatePresence initial={false}>
              {citations.map((c, i) => (
                <motion.li key={c.id + c.passage.slice(0, 20)} ref={(el) => { refs.current[c.id] = el; }}
                  initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>
                  <button type="button" onClick={() => onSelect(active === c.id ? null : c.id)}
                    className={`w-full rounded-lg border p-3 text-left transition-colors duration-200 ${active === c.id ? "border-signal bg-signal-dim/25" : "border-rule bg-void/40 hover:border-ink-3"}`}>
                    <div className="flex items-baseline gap-2">
                      <span className="mono text-[11px] text-signal">{c.id}</span>
                      <span className="text-[13px] font-medium leading-snug">{c.paper ?? "Knowledge graph"}{c.year ? ` (${c.year})` : ""}</span>
                    </div>
                    <p className={`mt-1.5 text-[12.5px] leading-[1.5] text-ink-2 ${active === c.id ? "" : "line-clamp-4"}`}>{c.passage}</p>
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </section>
  );
}
