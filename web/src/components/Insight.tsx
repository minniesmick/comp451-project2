"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { MASCOT } from "@/components/Mascot";
import type { Call, Plan, Table, UnderTheHood } from "@/lib/api";
import { ROOM } from "@/lib/rooms";

/** Side-by-side facts of the compared papers, taken from the knowledge graph (not from the language model). */
export function ComparisonTable({ table }: { table: Table }) {
  return (
    <motion.figure initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} className="mb-3 overflow-hidden rounded-md border border-line bg-hall/60">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] border-collapse text-left text-[12px]">
          <thead>
            <tr>
              <th className="w-[22%] border-b border-line px-2.5 py-2 align-bottom"><span className="label">from the graph</span></th>
              {table.columns.map((c) => (
                <th key={c.paper_id} className="border-b border-l border-line px-2.5 py-2 align-bottom" title={c.title}>
                  <span className="block text-[12.5px] font-semibold" style={{ color: ROOM[c.group].color }}>{c.short}</span>
                  <span className="mono block text-[10.5px] font-normal text-ink-3">{c.year}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row, r) => (
              <motion.tr key={row.label} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 + r * 0.07 }}>
                <th scope="row" className="border-b border-line px-2.5 py-2 align-top text-[11.5px] font-medium text-ink-3">{row.label}</th>
                {row.cells.map((cell, i) => (
                  <td key={i} className="border-b border-l border-line px-2.5 py-2 align-top text-ink-2">
                    {cell.length ? <ul className="grid gap-1">{cell.map((x) => <li key={x} className="leading-snug">{x}</li>)}</ul> : <span className="text-ink-3">not found</span>}
                  </td>
                ))}
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>
    </motion.figure>
  );
}

function CallRow({ call }: { call: Call }) {
  if (call.kind === "cypher") {
    return (
      <li className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5">
        <code className="mono line-clamp-2 break-all text-[11px] leading-snug text-ink-2">{call.query}</code>
        <span className="mono text-right text-[10.5px] text-ink-3">{call.rows} rows · {call.ms} ms</span>
      </li>
    );
  }
  if (call.kind === "llm") {
    return <li className="mono text-[11px] text-ink-2">{call.model}{call.json ? " · json" : call.streamed ? " · streamed" : ""} <span className="text-ink-3">· {call.tokens ?? "?"} tokens · {call.ms} ms</span></li>;
  }
  return (
    <li>
      <p className="mono text-[11px] text-ink-2">search “{call.query}”{call.scoped_to ? <span className="text-ink-3"> · papers {call.scoped_to.join(", ")}</span> : null}</p>
      <ul className="mt-1 flex flex-wrap gap-1.5">
        {call.hits.map((h, i) => (
          <li key={i} className="tag text-[10.5px]" style={{ color: "var(--color-ink-2)", borderColor: "var(--color-line-2)" }} title={`rrf ${h.rrf}`}>
            P{h.paper_id} <span className="text-ink-3">{h.score}</span>
            <span className="text-scout">{h.in_vector ? "v" : ""}</span><span className="text-quill">{h.in_text ? "t" : ""}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}

const AGENT_COLOR: Record<string, string> = { planner: MASCOT.pip.color, retriever: MASCOT.scout.color, answerer: MASCOT.quill.color, verifier: MASCOT.stamp.color };

/** What the system did for one answer: the plan, the time of every agent, the searches, the Cypher queries, the model calls. */
export function UnderTheHoodPanel({ hood, plan }: { hood: UnderTheHood; plan?: Plan }) {
  const [open, setOpen] = useState(false);
  const total = hood.steps.reduce((s, x) => s + x.seconds, 0) || 1;
  const cypher = hood.calls.filter((c) => c.kind === "cypher");
  const searches = hood.calls.filter((c) => c.kind === "search");
  const models = hood.calls.filter((c) => c.kind === "llm");
  return (
    <div className="mt-3 border-t border-line pt-2.5">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mono flex items-center gap-2 text-[11.5px] text-ink-3 transition-colors hover:text-ink">
        <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform .2s" }} aria-hidden><path d="m9 6 6 6-6 6" /></svg>
        under the hood · {cypher.length} Cypher · {searches.length} searches · {models.length} model calls · {total.toFixed(1)} s
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
            <div className="mt-3 grid gap-4 text-[12px]">
              <section>
                <p className="label mb-1.5">agents</p>
                <div className="flex h-2 overflow-hidden rounded-full bg-line">{hood.steps.map((s, i) => <span key={i} title={`${s.agent} ${s.seconds}s`} style={{ width: `${(s.seconds / total) * 100}%`, background: AGENT_COLOR[s.agent] }} />)}</div>
                <ul className="mt-2 grid gap-1">{hood.steps.map((s, i) => <li key={i} className="mono text-[11px] text-ink-2"><span style={{ color: AGENT_COLOR[s.agent] }}>{s.agent}</span> <span className="text-ink-3">{s.seconds}s</span> · {s.note}</li>)}</ul>
              </section>
              {plan && (
                <section>
                  <p className="label mb-1.5">plan</p>
                  <pre className="mono overflow-x-auto rounded-md border border-line bg-hall/60 p-2.5 text-[11px] leading-snug text-ink-2">{JSON.stringify({ intent: plan.intent, paper_ids: plan.paper_ids, topic: plan.topic, subtasks: plan.subtasks, agents: plan.agents }, null, 1)}</pre>
                </section>
              )}
              {searches.length > 0 && (
                <section>
                  <p className="label mb-1.5">hybrid search <span className="normal-case tracking-normal text-ink-3">(paper, score, v = vector, t = text)</span></p>
                  <ul className="grid gap-2.5">{searches.map((c, i) => <CallRow key={i} call={c} />)}</ul>
                </section>
              )}
              <section>
                <p className="label mb-1.5">Cypher</p>
                <ul className="grid max-h-[220px] gap-2 overflow-y-auto pr-1">{cypher.map((c, i) => <CallRow key={i} call={c} />)}</ul>
              </section>
              <section>
                <p className="label mb-1.5">models</p>
                <ul className="grid gap-1">{models.map((c, i) => <CallRow key={i} call={c} />)}</ul>
              </section>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
