"use client";

import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { getEntityPapers, getPaperGraph, type EntityPaper, type EntityType, type SubGraph } from "@/lib/api";
import { ROOM } from "@/lib/rooms";

export const ENTITY: Record<EntityType, { label: string; color: string }> = {
  ModelArchitecture: { label: "Model", color: "var(--color-pip)" },
  ResearchMethod: { label: "Method", color: "var(--color-room-general)" },
  Dataset: { label: "Dataset", color: "var(--color-room-bio)" },
  ResearchTask: { label: "Task", color: "var(--color-quill)" },
  EvaluationMetric: { label: "Metric", color: "var(--color-stamp)" },
  ExperimentalResult: { label: "Result", color: "oklch(90% 0.02 85)" },
  ResearchLimitation: { label: "Limitation", color: "var(--color-room-nested)" },
};
const TYPES = Object.keys(ENTITY) as EntityType[];

interface N extends SimulationNodeDatum { id: string; kind: "paper" | "entity"; type?: EntityType; name: string; value: string | null; mentions: number; r: number }

function layout(graph: SubGraph, W: number, H: number) {
  const nodes: N[] = [
    { id: "paper", kind: "paper", name: graph.paper.short, value: null, mentions: 0, r: 26, fx: W / 2, fy: H / 2 },
    ...graph.nodes.map((n, i) => ({ id: n.id, kind: "entity" as const, type: n.type, name: n.name, value: n.value, mentions: n.mentions, r: 7 + Math.min(11, n.mentions * 1.3), x: W / 2 + Math.cos(i) * 80, y: H / 2 + Math.sin(i) * 80 })),
  ];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const real = graph.links.filter((l) => byId.has(l.s) && byId.has(l.t));
  const linked = new Set(real.flatMap((l) => [l.s, l.t]));
  const sim = forceSimulation(nodes)
    .force("link", forceLink<N, SimulationLinkDatum<N>>([
      ...real.map((l) => ({ source: byId.get(l.s)!, target: byId.get(l.t)! })),
      ...graph.nodes.map((n) => ({ source: byId.get("paper")!, target: byId.get(n.id)! })),
    ]).distance((l) => (l.source === byId.get("paper") ? (linked.has((l.target as N).id) ? 120 : 170) : 80)).strength(0.25))
    .force("charge", forceManyBody().strength(-260))
    .force("center", forceCenter(W / 2, H / 2))
    .force("x", forceX(W / 2).strength(0.05))
    .force("y", forceY(H / 2).strength(0.07))
    .force("collide", forceCollide<N>((n) => n.r + 20))
    .stop();
  for (let i = 0; i < 400; i++) sim.tick();
  for (const n of nodes) { n.x = Math.max(60, Math.min(W - 60, n.x ?? W / 2)); n.y = Math.max(44, Math.min(H - 50, n.y ?? H / 2)); }
  return { nodes, byId, real };
}

export function PaperGraph({ paperId, onPickPaper, onAsk, onBack }: { paperId: number; onPickPaper: (id: number) => void; onAsk: (question: string) => void; onBack: () => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: 520 });
  const [graph, setGraph] = useState<SubGraph | null>(null);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [also, setAlso] = useState<EntityPaper[] | null>(null);
  const [hidden, setHidden] = useState<Set<EntityType>>(new Set());

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const watch = new ResizeObserver(([entry]) => setSize((s) => {
      const w = Math.max(420, Math.round(entry.contentRect.width)), h = Math.max(360, Math.round(entry.contentRect.height));
      return Math.abs(s.w - w) < 24 && Math.abs(s.h - h) < 24 ? s : { w, h };
    }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    let live = true;
    setGraph(null); setFailed(false); setPicked(null); setAlso(null);
    getPaperGraph(paperId).then((g) => live && setGraph(g)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [paperId]);

  useEffect(() => {
    if (!picked) { setAlso(null); return; }
    let live = true;
    getEntityPapers(picked).then((p) => live && setAlso(p)).catch(() => live && setAlso([]));
    return () => { live = false; };
  }, [picked]);

  const view = useMemo(() => (graph ? layout(graph, size.w, size.h) : null), [graph, size.w, size.h]);
  const focus = picked ?? hover;
  const near = useMemo(() => {
    const s = new Set<string>();
    if (!view || !focus) return s;
    for (const l of view.real) { if (l.s === focus) s.add(l.t); if (l.t === focus) s.add(l.s); }
    return s;
  }, [view, focus]);
  const room = graph ? ROOM[graph.paper.group].color : "var(--color-ink-3)";
  const shown = focus ? view?.byId.get(focus) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 pt-3">
        <button type="button" onClick={onBack} className="mono rounded-md border border-line-2 px-2.5 py-1 text-[11.5px] text-ink-2 transition-colors hover:border-gold hover:text-ink">← hall</button>
        <p className="min-w-0 flex-1 truncate text-[13.5px] font-semibold" title={graph?.paper.title}>{graph?.paper.title ?? "Loading…"}</p>
        {graph && <button type="button" onClick={() => onAsk(`Show me the details of ${graph.paper.title}`)} className="rounded-md px-3 py-1 text-[12.5px] font-semibold text-hall transition-transform active:scale-[0.97]" style={{ background: room }}>Ask about this paper</button>}
      </div>
      <ul className="flex flex-wrap gap-1.5 px-5 pt-2.5" aria-label="Entity types">
        {TYPES.map((t) => {
          const count = graph?.nodes.filter((n) => n.type === t).length ?? 0;
          const off = hidden.has(t);
          return (
            <li key={t}>
              <button type="button" disabled={!count} aria-pressed={!off} onClick={() => setHidden((h) => { const n = new Set(h); if (n.has(t)) n.delete(t); else n.add(t); return n; })}
                className="tag transition-opacity disabled:opacity-25" style={{ color: ENTITY[t].color, borderColor: `color-mix(in oklch, ${ENTITY[t].color} ${off ? 20 : 55}%, transparent)`, opacity: off ? 0.45 : 1 }}>
                <span className="size-1.5 rounded-full" style={{ background: ENTITY[t].color }} />{ENTITY[t].label} <span className="text-ink-3">{count}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <div ref={stage} className="relative min-h-0 flex-1">
        {failed ? (
          <p className="absolute inset-0 grid place-items-center px-8 text-center text-sm text-ink-3">The graph of this paper could not be loaded.</p>
        ) : !view || !graph ? (
          <p className="absolute inset-0 grid place-items-center text-sm text-ink-3">Reading the graph…</p>
        ) : graph.nodes.length === 0 ? (
          <p className="absolute inset-0 grid place-items-center px-8 text-center text-sm text-ink-3">No entities were extracted from this paper.</p>
        ) : (
          <svg viewBox={`0 0 ${size.w} ${size.h}`} className="absolute inset-0 size-full" role="group" aria-label="Entities and relations of the paper">
            <defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="var(--color-ink-3)" /></marker></defs>
            {view.nodes.filter((n) => n.kind === "entity" && !hidden.has(n.type!)).map((n, i) => (
              <motion.line key={`m${n.id}`} x1={view.nodes[0].x} y1={view.nodes[0].y} x2={n.x} y2={n.y} stroke={ENTITY[n.type!].color} strokeWidth={0.8} strokeDasharray="2 5"
                initial={{ opacity: 0 }} animate={{ opacity: focus && focus !== n.id && !near.has(n.id) ? 0.05 : 0.28 }} transition={{ delay: 0.1 + i * 0.015 }} />
            ))}
            {view.real.filter((l) => !hidden.has(view.byId.get(l.s)!.type!) && !hidden.has(view.byId.get(l.t)!.type!)).map((l, i) => {
              const a = view.byId.get(l.s)!, b = view.byId.get(l.t)!;
              const hot = focus === l.s || focus === l.t;
              const dx = b.x! - a.x!, dy = b.y! - a.y!, len = Math.hypot(dx, dy) || 1;
              const x2 = b.x! - (dx / len) * (b.r + 3), y2 = b.y! - (dy / len) * (b.r + 3);
              return (
                <g key={`${l.s}-${l.t}-${l.type}`}>
                  <motion.path d={`M${a.x},${a.y} L${x2},${y2}`} stroke={hot ? "var(--color-ink)" : "var(--color-ink-3)"} strokeWidth={hot ? 1.8 : 1} markerEnd="url(#arrow)" fill="none"
                    initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: focus && !hot ? 0.12 : 0.75 }} transition={{ pathLength: { duration: 0.8, delay: 0.3 + i * 0.03 }, opacity: { duration: 0.25 } }} />
                  {hot && <text x={(a.x! + b.x!) / 2} y={(a.y! + b.y!) / 2 - 5} textAnchor="middle" fontSize="9.5" fontFamily="var(--font-mono)" fill="var(--color-ink)" style={{ paintOrder: "stroke", stroke: "var(--color-hall)", strokeWidth: 3 }}>{l.type}</text>}
                </g>
              );
            })}
            {view.nodes.filter((n) => n.kind === "entity" && !hidden.has(n.type!)).map((n, i) => {
              const c = ENTITY[n.type!].color;
              const dim = !!focus && focus !== n.id && !near.has(n.id);
              return (
                <g key={n.id} transform={`translate(${n.x},${n.y})`}>
                  <motion.g style={{ cursor: "pointer" }} tabIndex={0} role="button" aria-label={`${ENTITY[n.type!].label}: ${n.name}`}
                    onHoverStart={() => setHover(n.id)} onHoverEnd={() => setHover(null)} onFocus={() => setHover(n.id)} onBlur={() => setHover(null)}
                    onClick={() => setPicked((p) => (p === n.id ? null : n.id))} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setPicked((p) => (p === n.id ? null : n.id)); } }}
                    initial={{ opacity: 0, scale: 0.2 }} animate={{ opacity: dim ? 0.3 : 1, scale: picked === n.id ? 1.18 : 1 }} transition={{ delay: 0.15 + i * 0.025, type: "spring", stiffness: 300, damping: 22 }}>
                    <circle r={n.r + 7} fill="transparent" />
                    <circle r={n.r} fill={`color-mix(in oklch, ${c} 30%, var(--color-hall))`} stroke={c} strokeWidth={picked === n.id ? 3 : 1.6} />
                    <text y={n.r + 13} textAnchor="middle" fontSize="10.5" fontFamily="var(--font-mono)" fill={dim ? "var(--color-ink-3)" : "var(--color-ink)"} style={{ pointerEvents: "none", paintOrder: "stroke", stroke: "var(--color-hall)", strokeWidth: 3 }}>{n.name.length > 24 ? n.name.slice(0, 23) + "…" : n.name}</text>
                  </motion.g>
                </g>
              );
            })}
            <g transform={`translate(${view.nodes[0].x},${view.nodes[0].y})`}>
              <motion.circle r={view.nodes[0].r + 8} fill="none" stroke={room} strokeWidth={1.4} animate={{ opacity: [0.7, 0.1], scale: [1, 1.2] }} transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }} />
              <circle r={view.nodes[0].r} fill={`color-mix(in oklch, ${room} 28%, var(--color-hall))`} stroke={room} strokeWidth={2.4} />
              <text textAnchor="middle" y={4} fontSize="11" fontWeight={700} fontFamily="var(--font-mono)" fill="var(--color-ink)">{graph.paper.short.length > 9 ? graph.paper.short.slice(0, 8) + "…" : graph.paper.short}</text>
            </g>
          </svg>
        )}
        <AnimatePresence>
          {shown && shown.kind === "entity" && (
            <motion.aside key={shown.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}
              className="absolute bottom-3 left-4 max-w-[min(34rem,calc(100%-2rem))] rounded-lg border bg-hall/92 px-3.5 py-2.5 backdrop-blur" style={{ borderColor: ENTITY[shown.type!].color }}>
              <p className="mono text-[10.5px] uppercase tracking-wider" style={{ color: ENTITY[shown.type!].color }}>{ENTITY[shown.type!].label} · mentioned in {shown.mentions} passage{shown.mentions === 1 ? "" : "s"}</p>
              <p className="mt-0.5 text-[13.5px] font-semibold leading-snug">{shown.name}{shown.value ? <span className="mono ml-2 text-ink-2">{shown.value}</span> : null}</p>
              {picked === shown.id && (
                <div className="mt-2">
                  <p className="label mb-1.5">{also ? `also in ${Math.max(0, also.filter((p) => p.id !== paperId).length)} other paper${also.filter((p) => p.id !== paperId).length === 1 ? "" : "s"}` : "looking up papers…"}</p>
                  <div className="flex max-h-[84px] flex-wrap gap-1.5 overflow-y-auto">
                    {also?.filter((p) => p.id !== paperId).map((p) => (
                      <button key={p.id} type="button" onClick={() => onPickPaper(p.id)} title={p.title} className="tag transition-colors hover:text-ink" style={{ color: ROOM[p.group].color, borderColor: `color-mix(in oklch, ${ROOM[p.group].color} 50%, transparent)` }}>{p.short}</button>
                    ))}
                  </div>
                </div>
              )}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
