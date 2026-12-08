"use client";

import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import type { GraphData, GraphPaper, Group } from "@/lib/api";

const W = 1000;
const H = 560;
const GROUP_COLOR: Record<Group, string> = {
  "General NER and CoNLL-2003": "var(--color-g-general)",
  "Nested NER": "var(--color-g-nested)",
  "Biomedical NER": "var(--color-g-bio)",
};
const GROUP_LABEL: Record<Group, string> = { "General NER and CoNLL-2003": "General · CoNLL-2003", "Nested NER": "Nested", "Biomedical NER": "Biomedical" };
const CENTERS: Record<Group, [number, number]> = {
  "General NER and CoNLL-2003": [0.27, 0.5],
  "Nested NER": [0.74, 0.3],
  "Biomedical NER": [0.68, 0.76],
};

interface Node extends SimulationNodeDatum { id: number; paper: GraphPaper; cited: number; r: number }

/** Layout runs once, off-screen: clusters by topic, citations pull linked papers together. */
function useLayout(graph: GraphData | null) {
  return useMemo(() => {
    if (!graph) return null;
    const cited = new Map<number, number>();
    for (const l of graph.links) cited.set(l.t, (cited.get(l.t) ?? 0) + 1);
    const nodes: Node[] = graph.papers.map((p, i) => ({
      id: p.id, paper: p, cited: cited.get(p.id) ?? 0, r: 7 + Math.min(11, (cited.get(p.id) ?? 0) * 1.1),
      x: W * CENTERS[p.group][0] + Math.cos(i) * 40, y: H * CENTERS[p.group][1] + Math.sin(i) * 40,
    }));
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const links: SimulationLinkDatum<Node>[] = graph.links.filter((l) => byId.has(l.s) && byId.has(l.t)).map((l) => ({ source: byId.get(l.s)!, target: byId.get(l.t)! }));
    const sim = forceSimulation(nodes)
      .force("link", forceLink<Node, SimulationLinkDatum<Node>>(links).distance(70).strength(0.04))
      .force("charge", forceManyBody().strength(-120))
      .force("x", forceX<Node>((n) => W * CENTERS[n.paper.group][0]).strength(0.16))
      .force("y", forceY<Node>((n) => H * CENTERS[n.paper.group][1]).strength(0.2))
      .force("collide", forceCollide<Node>((n) => n.r + 16))
      .stop();
    for (let i = 0; i < 320; i++) sim.tick();
    for (const n of nodes) { n.x = Math.max(70, Math.min(W - 70, n.x ?? 0)); n.y = Math.max(50, Math.min(H - 50, n.y ?? 0)); }
    return { nodes, byId, links: graph.links.filter((l) => byId.has(l.s) && byId.has(l.t)) };
  }, [graph]);
}

export function Constellation({ graph, focus, retrieved, working }: { graph: GraphData | null; focus: number | null; retrieved: number[]; working: boolean }) {
  const layout = useLayout(graph);
  const [hover, setHover] = useState<number | null>(null);
  const lit = new Set(retrieved);
  const shown = hover ?? focus;
  const related = useMemo(() => {
    const s = new Set<number>();
    if (shown == null || !layout) return s;
    for (const l of layout.links) { if (l.s === shown) s.add(l.t); if (l.t === shown) s.add(l.s); }
    return s;
  }, [shown, layout]);

  return (
    <section className="panel relative flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Citation map of the paper collection">
      <div className="flex items-center justify-between px-4 pt-3.5">
        <h2 className="label">Collection map · citations between papers</h2>
        <ul className="flex gap-4">
          {(Object.keys(GROUP_LABEL) as Group[]).map((g) => (
            <li key={g} className="flex items-center gap-1.5 text-[11.5px] text-ink-2">
              <span className="size-2 rounded-full" style={{ background: GROUP_COLOR[g] }} />{GROUP_LABEL[g]}
            </li>
          ))}
        </ul>
      </div>
      <div className="relative min-h-0 flex-1">
        {!layout ? (
          <p className="absolute inset-0 grid place-items-center text-sm text-ink-3">Waiting for the knowledge graph…</p>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 size-full" role="img" aria-label="Papers as nodes, citations as lines">
            {working && (
              <motion.circle cx={W / 2} cy={H / 2} r={20} fill="none" stroke="var(--color-signal)" strokeWidth={1}
                initial={{ r: 20, opacity: 0.5 }} animate={{ r: 520, opacity: 0 }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeOut" }} />
            )}
            <g>
              {layout.links.map((l, i) => {
                const a = layout.byId.get(l.s)!, b = layout.byId.get(l.t)!;
                const hot = shown != null && (l.s === shown || l.t === shown);
                const mx = (a.x! + b.x!) / 2, my = (a.y! + b.y!) / 2 - 0.12 * Math.abs(b.x! - a.x!);
                return (
                  <motion.path key={i} d={`M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`} fill="none"
                    stroke={hot ? "var(--color-signal)" : "var(--color-ink-3)"} strokeWidth={hot ? 1.4 : 0.6}
                    initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: hot ? 0.95 : shown != null ? 0.07 : 0.22 }}
                    transition={{ pathLength: { duration: 1.1, delay: 0.4 + (i % 24) * 0.02, ease: [0.16, 1, 0.3, 1] }, opacity: { duration: 0.3 } }} />
                );
              })}
            </g>
            <g>
              {layout.nodes.map((n, i) => {
                const isFocus = n.id === focus, isLit = lit.has(n.id), isRel = related.has(n.id), isHover = n.id === hover;
                const dim = shown != null && !isFocus && !isRel && !isHover && !isLit;
                const color = GROUP_COLOR[n.paper.group];
                return (
                  <motion.g key={n.id} style={{ cursor: "pointer" }} onHoverStart={() => setHover(n.id)} onHoverEnd={() => setHover(null)}
                    initial={{ opacity: 0, scale: 0.2 }} animate={{ opacity: dim ? 0.3 : 1, scale: 1 }}
                    transition={{ delay: 0.12 + i * 0.025, duration: 0.55, ease: [0.16, 1, 0.3, 1] }} transform={`translate(${n.x},${n.y})`}>
                    {(isLit || isFocus) && (
                      <motion.circle r={n.r + 6} fill="none" stroke={isFocus ? "var(--color-alert)" : color} strokeWidth={1.5}
                        animate={{ r: [n.r + 4, n.r + 11], opacity: [0.9, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeOut" }} />
                    )}
                    <circle r={n.r + 8} fill="transparent" />
                    <circle r={n.r} fill={color} fillOpacity={isFocus || isLit || isHover ? 0.95 : 0.55} stroke={isFocus ? "var(--color-alert)" : color} strokeWidth={isFocus ? 2.5 : 1} />
                    <text y={n.r + 14} textAnchor="middle" className="mono" fontSize={11} fill="var(--color-ink-2)" opacity={isFocus || isLit || isHover || isRel ? 1 : 0.5} style={{ pointerEvents: "none" }}>{n.paper.short.length > 22 ? n.paper.short.slice(0, 21) + "…" : n.paper.short}</text>
                  </motion.g>
                );
              })}
            </g>
          </svg>
        )}
        <AnimatePresence>
          {shown != null && layout?.byId.get(shown) && (
            <motion.aside key={shown} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute bottom-3 left-4 max-w-[min(34rem,calc(100%-2rem))] rounded-lg border border-rule bg-void/85 px-3.5 py-2.5 backdrop-blur">
              <p className="text-[13.5px] font-medium leading-snug">{layout.byId.get(shown)!.paper.title}</p>
              <p className="mono mt-1 text-[11.5px] text-ink-3">paper {shown} · {layout.byId.get(shown)!.paper.venue} · cited by {layout.byId.get(shown)!.cited} in the collection</p>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
