"use client";

import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import BrainCircuitIcon from "@/icons/brain-circuit-icon";
import MagnifierIcon from "@/icons/magnifier-icon";
import ShieldCheck from "@/icons/shield-check";
import SparklesIcon from "@/icons/sparkles-icon";
import type { AnimatedIconHandle } from "@/icons/types";
import type { AgentName } from "@/lib/api";

export type AgentState = "idle" | "working" | "done" | "skipped";
export interface AgentView { state: AgentState; note: string; seconds?: number; rounds?: number }

const AGENTS: { name: AgentName; title: string; role: string; Icon: typeof BrainCircuitIcon }[] = [
  { name: "planner", title: "Planner", role: "Understands and splits the question", Icon: BrainCircuitIcon },
  { name: "retriever", title: "Retriever", role: "Passages and graph relations", Icon: MagnifierIcon },
  { name: "answerer", title: "Answerer", role: "Compares and writes with citations", Icon: SparklesIcon },
  { name: "verifier", title: "Verifier", role: "Checks every sentence", Icon: ShieldCheck },
];

function Node({ agent, view, index }: { agent: (typeof AGENTS)[number]; view: AgentView; index: number }) {
  const icon = useRef<AnimatedIconHandle>(null);
  useEffect(() => {
    if (view.state === "working") icon.current?.startAnimation();
    else icon.current?.stopAnimation();
  }, [view.state]);
  const tone = { idle: "border-rule text-ink-3", working: "border-signal text-signal", done: "border-ok/70 text-ok", skipped: "border-rule/50 text-ink-3/50" }[view.state];
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + index * 0.07, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className={`relative z-10 min-w-0 flex-1 rounded-xl border bg-deck-2/80 p-3 transition-colors duration-300 ${tone}`}
    >
      {view.state === "working" && (
        <motion.span aria-hidden className="absolute inset-0 rounded-xl border border-signal"
          animate={{ opacity: [0.7, 0], scale: [1, 1.06] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }} />
      )}
      <div className="flex items-center gap-2.5">
        <agent.Icon ref={icon} size={20} />
        <span className="text-[13.5px] font-semibold text-ink">{agent.title}</span>
        {view.rounds && view.rounds > 1 ? <span className="mono ml-auto text-[10.5px] text-amber">round {view.rounds}</span> : null}
      </div>
      <p className="mt-1.5 truncate text-[12px] text-ink-3">{agent.role}</p>
      <p className="mono mt-1.5 h-[2.6em] overflow-hidden text-[11px] leading-[1.3] text-ink-2">
        {view.state === "skipped" ? "not needed" : view.state === "working" ? "working…" : view.note}
      </p>
      {view.seconds !== undefined && view.state === "done" && <span className="mono absolute right-3 top-3 text-[10.5px] text-ink-3">{view.seconds}s</span>}
    </motion.div>
  );
}

function Wire({ live, done }: { live: boolean; done: boolean }) {
  return (
    <div className="relative z-0 -mx-1 h-px w-6 shrink-0 self-center sm:w-9" aria-hidden>
      <div className={`absolute inset-0 transition-colors duration-300 ${done ? "bg-ok/60" : live ? "bg-signal" : "bg-rule"}`} />
      {live && (
        <motion.span className="absolute -top-[2.5px] size-[6px] rounded-full bg-signal shadow-[0_0_10px_var(--color-signal)]"
          initial={{ left: "-10%" }} animate={{ left: "100%" }} transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }} />
      )}
    </div>
  );
}

export function FlowStrip({ agents }: { agents: Record<AgentName, AgentView> }) {
  return (
    <section className="panel p-4" aria-label="Agent workflow">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="label">Agent workflow · shared state</h2>
        <span className="label">LangGraph</span>
      </div>
      <div className="flex items-stretch">
        {AGENTS.map((agent, i) => (
          <div key={agent.name} className="flex min-w-0 flex-1 items-stretch">
            <Node agent={agent} view={agents[agent.name]} index={i} />
            {i < AGENTS.length - 1 && (
              <Wire live={agents[agent.name].state === "done" && agents[AGENTS[i + 1].name].state === "working"} done={agents[agent.name].state === "done" && agents[AGENTS[i + 1].name].state !== "idle"} />
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
