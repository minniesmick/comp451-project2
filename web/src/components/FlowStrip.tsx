"use client";

import { AnimatePresence, motion } from "motion/react";
import { Mascot, MASCOT, type MascotKind, type MascotMood } from "@/components/Mascot";
import type { AgentName } from "@/lib/api";

export type AgentState = "asleep" | "idle" | "working" | "done" | "skipped";
export interface AgentView { state: AgentState; note: string; seconds?: number; rounds?: number }

const STATIONS: { name: AgentName; kind: MascotKind; doing: string }[] = [
  { name: "planner", kind: "pip", doing: "parsing question, building plan" },
  { name: "retriever", kind: "scout", doing: "querying vector index and graph" },
  { name: "answerer", kind: "quill", doing: "composing answer with citations" },
  { name: "verifier", kind: "stamp", doing: "checking claims against evidence" },
];

const MOOD: Record<AgentView["state"], MascotMood> = { asleep: "asleep", idle: "idle", working: "working", done: "done", skipped: "asleep" };

function Station({ station, view, index }: { station: (typeof STATIONS)[number]; view: AgentView; index: number }) {
  const { color, name, job, code } = MASCOT[station.kind];
  const working = view.state === "working";
  const line = view.state === "asleep" ? "booting…" : view.state === "idle" ? "standby" : working ? station.doing : view.state === "skipped" ? "not required for this question" : view.note;
  const dot = view.state === "done" ? "var(--color-ok)" : working ? color : "var(--color-line-2)";
  return (
    <motion.li
      initial={{ opacity: 0, y: 12 }} animate={{ opacity: view.state === "skipped" ? 0.55 : view.state === "asleep" ? 0.7 : 1, y: 0 }} transition={{ delay: 0.1 + index * 0.07, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="relative flex min-w-0 flex-col overflow-hidden rounded-[10px] border bg-floor-2"
      style={{ borderColor: working ? color : "var(--color-line)", boxShadow: working ? `0 0 0 1px ${color}, 0 10px 30px -14px ${color}` : undefined, transition: "border-color .25s, box-shadow .25s" }}>
      <div className="flex items-center justify-between px-2.5 pb-1.5 pt-2">
        <span className="mono flex items-baseline gap-1.5 text-[11px] tracking-wide"><span className="text-ink-3">{code}</span><span className="font-semibold uppercase" style={{ color }}>{job}</span></span>
        <motion.span aria-hidden className="size-1.5 rounded-full" animate={{ background: dot, opacity: working ? [1, 0.3, 1] : 1 }} transition={{ opacity: { duration: 1, repeat: working ? Infinity : 0 } }} />
      </div>
      {/* portrait: the analyst at her desk, lit by her own colour */}
      <div className="relative mx-2 h-[112px] overflow-hidden rounded-md border border-line"
        style={{ background: `radial-gradient(ellipse at 50% 100%, color-mix(in oklch, ${color} ${working ? 34 : 18}%, transparent), transparent 70%), var(--color-well)`, transition: "background .3s" }}>
        <div aria-hidden className="absolute inset-0 opacity-30" style={{ backgroundImage: "linear-gradient(var(--color-line) 1px, transparent 1px)", backgroundSize: "100% 14px" }} />
        <div className="absolute inset-x-0 bottom-[2px] flex justify-center"><Mascot kind={station.kind} mood={MOOD[view.state]} size={100} /></div>
        {working && <span aria-hidden className="pointer-events-none absolute inset-x-0 h-[26%]" style={{ background: `linear-gradient(transparent, color-mix(in oklch, ${color} 40%, transparent), transparent)`, animation: "scan 1.6s linear infinite" }} />}
        <span className="mono absolute left-1.5 top-1 text-[9.5px] uppercase tracking-widest text-ink-3/80">{name}</span>
      </div>
      <p className="mono mx-2.5 mt-2 min-h-[2.7em] text-[11.5px] leading-[1.35] text-ink-2"><span style={{ color }}>&gt;</span> {line}</p>
      <div className="mx-2.5 mb-2.5 mt-1.5 flex items-center gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <motion.span key={i} className="h-[3px] flex-1 rounded-full" animate={{ background: view.state === "done" || (working && i === 0) ? color : "var(--color-line)", opacity: working && i === 0 ? [1, 0.35, 1] : 1 }} transition={{ duration: 0.9, repeat: working && i === 0 ? Infinity : 0 }} />
        ))}
        {view.seconds !== undefined && view.state === "done" && <span className="mono ml-1.5 text-[10.5px] text-ink-3">{view.seconds}s</span>}
        {view.rounds && view.rounds > 1 ? <span className="mono ml-1.5 rounded px-1 text-[10px] font-semibold text-hall" style={{ background: "var(--color-warn)" }}>R{view.rounds}</span> : null}
      </div>
    </motion.li>
  );
}

export function FlowStrip({ agents }: { agents: Record<AgentName, AgentView> }) {
  const order = STATIONS.map((s) => agents[s.name]);
  const workingIndex = order.findIndex((a) => a.state === "working");
  const finished = order.every((a) => a.state === "done" || a.state === "skipped") && order.some((a) => a.state === "done");
  const lastDone = order.map((a) => a.state).lastIndexOf("done");
  const parcelIndex = workingIndex >= 0 ? workingIndex : finished ? lastDone : -1;
  const moving = workingIndex >= 0;
  return (
    <section className="room p-3.5 pb-4" aria-label="Agent workflow">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="display text-[15px]">Analysts</h2>
        <span className="label">one shared state · LangGraph</span>
      </div>
      <div className="relative">
        <ol className="relative grid grid-cols-4 gap-2.5">
          {STATIONS.map((s, i) => <Station key={s.name} station={s} view={agents[s.name]} index={i} />)}
        </ol>
        {/* the question travels as a packet along a data line under the stations */}
        <svg aria-hidden className="mt-2.5 h-2 w-full" preserveAspectRatio="none" viewBox="0 0 100 4">
          <line x1="12.5" y1="2" x2="87.5" y2="2" stroke="var(--color-line)" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
          <line x1="12.5" y1="2" x2="87.5" y2="2" stroke="var(--color-ink-3)" strokeWidth="1.4" strokeDasharray="4 5" vectorEffect="non-scaling-stroke" style={{ animation: moving ? "belt .6s linear infinite" : undefined }} />
        </svg>
        <AnimatePresence>
          {parcelIndex >= 0 && (
            <motion.div key="packet" aria-hidden className="absolute bottom-[-1px] z-10 size-3.5 -translate-x-1/2 rounded-[3px] border-2 border-hall bg-ink shadow-[0_0_14px_-1px_var(--color-gold)]"
              initial={{ left: "12.5%", opacity: 0, scale: 0.4 }} animate={{ left: `${12.5 + parcelIndex * 25}%`, opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.4 }}
              transition={{ left: { type: "spring", stiffness: 150, damping: 20 }, opacity: { duration: 0.2 } }} />
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
