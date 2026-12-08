"use client";

import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { PaperGraph } from "@/components/PaperGraph";
import type { GraphData, GraphPaper, Group } from "@/lib/api";
import { ROOM } from "@/lib/rooms";

export { ROOM };

/** Where each room sits, as fractions of the hall. A tall hall stacks the rooms in a zigzag, a wide hall puts them side by side. */
const CENTERS_WIDE: Record<Group, [number, number]> = {
  "General NER and CoNLL-2003": [0.26, 0.52],
  "Nested NER": [0.74, 0.3],
  "Biomedical NER": [0.7, 0.78],
};
const CENTERS_TALL: Record<Group, [number, number]> = {
  "General NER and CoNLL-2003": [0.4, 0.17],
  "Nested NER": [0.6, 0.5],
  "Biomedical NER": [0.4, 0.84],
};

interface Rack extends SimulationNodeDatum { id: number; paper: GraphPaper; cited: number; h: number }

function useHall(graph: GraphData | null, W: number, H: number) {
  return useMemo(() => {
    if (!graph) return null;
    const CENTERS = W / H >= 1.25 ? CENTERS_WIDE : CENTERS_TALL;
    const cited = new Map<number, number>();
    for (const l of graph.links) cited.set(l.t, (cited.get(l.t) ?? 0) + 1);
    const racks: Rack[] = graph.papers.map((p, i) => ({
      id: p.id, paper: p, cited: cited.get(p.id) ?? 0, h: 34 + Math.min(16, (cited.get(p.id) ?? 0) * 1.4),
      x: W * CENTERS[p.group][0] + Math.cos(i * 2.4) * 50, y: H * CENTERS[p.group][1] + Math.sin(i * 2.4) * 50,
    }));
    const byId = new Map(racks.map((n) => [n.id, n]));
    const links = graph.links.filter((l) => byId.has(l.s) && byId.has(l.t));
    const simLinks: SimulationLinkDatum<Rack>[] = links.map((l) => ({ source: byId.get(l.s)!, target: byId.get(l.t)! }));
    const sim = forceSimulation(racks)
      .force("link", forceLink<Rack, SimulationLinkDatum<Rack>>(simLinks).distance(80).strength(0.03))
      .force("charge", forceManyBody().strength(-120))
      .force("x", forceX<Rack>((n) => W * CENTERS[n.paper.group][0]).strength(0.28))
      .force("y", forceY<Rack>((n) => H * CENTERS[n.paper.group][1]).strength(0.5))
      .force("collide", forceCollide<Rack>(37))
      .stop();
    for (let i = 0; i < 360; i++) sim.tick();
    for (const n of racks) { n.x = Math.max(64, Math.min(W - 64, n.x ?? 0)); n.y = Math.max(86, Math.min(H - 60, n.y ?? 0)); }
    const rooms = (Object.keys(ROOM) as Group[]).map((g) => {
      const mine = racks.filter((r) => r.paper.group === g);
      const x0 = Math.min(...mine.map((r) => r.x!)) - 58, x1 = Math.max(...mine.map((r) => r.x!)) + 58;
      const y0 = Math.min(...mine.map((r) => r.y!)) - 52, y1 = Math.max(...mine.map((r) => r.y!)) + 60;
      return { group: g, x: x0, y: y0, w: x1 - x0, h: y1 - y0, count: mine.length };
    });
    // rooms must not overlap: where two boxes touch, each gives up half of the shared strip
    const sorted = [...rooms].sort((a, b) => a.y - b.y);
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i], b = sorted[j];
        const sharesColumns = a.x < b.x + b.w && b.x < a.x + a.w;
        const overlap = a.y + a.h - b.y;
        if (sharesColumns && overlap > -6) {
          const cut = Math.ceil(overlap / 2) + 6;
          a.h -= cut; b.y += cut; b.h -= cut;
        }
      }
    }
    return { racks, byId, links, rooms };
  }, [graph, W, H]);
}

function RackUnit({ rack, online, focus, hovered, dim, pinging, order, onHover, onPick }: {
  rack: Rack; online: boolean; focus: boolean; hovered: boolean; dim: boolean; pinging: boolean; order: number;
  onHover: (id: number | null) => void; onPick: (id: number) => void;
}) {
  const room = ROOM[rack.paper.group].color;
  const w = 44, h = rack.h;
  const slots = 3;
  return (
    <g transform={`translate(${rack.x},${rack.y})`}>
    <motion.g style={{ cursor: "pointer" }} tabIndex={0} role="button" aria-label={`Open ${rack.paper.title}`}
      onHoverStart={() => onHover(rack.id)} onHoverEnd={() => onHover(null)} onFocus={() => onHover(rack.id)} onBlur={() => onHover(null)} onClick={() => onPick(rack.id)}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPick(rack.id); } }}
      initial={{ opacity: 0, y: -14, scale: 0.6 }} animate={{ opacity: dim ? 0.38 : 1, y: 0, scale: hovered ? 1.12 : 1 }}
      transition={{ opacity: { duration: 0.3 }, y: { delay: 0.1 + order * 0.03, duration: 0.55, ease: [0.16, 1, 0.3, 1] }, scale: { type: "spring", stiffness: 380, damping: 20 } }}>
      {(focus || online) && (
        <motion.rect x={-w / 2 - 6} y={-h / 2 - 6} width={w + 12} height={h + 12} rx={12} fill="none" stroke={focus ? "var(--color-stamp)" : room} strokeWidth={focus ? 2.5 : 1.6}
          animate={{ opacity: [0.9, 0.15], scale: [1, 1.09] }} style={{ transformOrigin: "0 0" }} transition={{ duration: 1.7, repeat: Infinity, ease: "easeOut" }} />
      )}
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={8} fill="var(--color-floor-2)" stroke={online || focus ? room : "var(--color-line-2)"} strokeWidth={online || focus ? 2.2 : 1.4} />
      <rect x={-w / 2 + 1} y={-h / 2 + 1} width={w - 2} height={7} rx={6} fill={room} opacity={online || focus ? 1 : 0.45} />
      {Array.from({ length: slots }, (_, i) => (
        <g key={i} transform={`translate(${-w / 2 + 6},${-h / 2 + 13 + i * ((h - 20) / slots)})`}>
          <rect width={w - 12} height={4.6} rx={2.3} fill="var(--color-well)" />
          <rect width={w - 12} height={4.6} rx={2.3} fill={online ? "var(--color-gold)" : room} opacity={online ? 0.95 : 0.22}
            style={{ transformOrigin: "left center", transformBox: "fill-box", animation: online ? `flicker ${1.1 + i * 0.37}s ease-in-out ${i * 0.2}s infinite` : undefined }} />
        </g>
      ))}
      <circle cx={w / 2 - 6} cy={-h / 2 + 4.5} r={2.1} fill={online ? "var(--color-gold)" : pinging ? "var(--color-warn)" : "var(--color-ink-3)"}
        style={{ animation: online ? "blink-led 1.2s ease-in-out infinite" : pinging ? `blink-led .5s ease-in-out ${order * 0.06}s infinite` : undefined }} />
      <text y={h / 2 + 15} textAnchor="middle" fontSize={11} fontFamily="var(--font-mono)" fill={online || focus || hovered ? "var(--color-ink)" : "var(--color-ink-3)"} style={{ pointerEvents: "none" }}>
        {rack.paper.short.length > 20 ? rack.paper.short.slice(0, 19) + "…" : rack.paper.short}
      </text>
    </motion.g>
    </g>
  );
}

export function ServerHall({ graph, focus, retrieved, working, selected, onSelect, onAsk }: {
  graph: GraphData | null; focus: number | null; retrieved: number[]; working: boolean; selected: number | null; onSelect: (id: number | null) => void; onAsk: (question: string) => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: 560 });
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((s) => (Math.abs(s.w - width) < 24 && Math.abs(s.h - height) < 24 ? s : { w: Math.max(420, Math.round(width)), h: Math.max(380, Math.round(height)) }));
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  const hall = useHall(graph, size.w, size.h);
  const uid = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  const online = useMemo(() => new Set(retrieved), [retrieved]);
  const shown = hover ?? focus;
  const total = hall?.racks.length ?? 25;
  const lit = (l: { s: number; t: number }) => (online.has(l.s) && online.has(l.t)) || (shown != null && (l.s === shown || l.t === shown));
  const litLinks = hall ? hall.links.filter(lit) : [];

  return (
    <section className="room flex min-h-0 flex-1 flex-col overflow-hidden" aria-label="Server hall: the paper collection and its citations">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 pt-4">
        <div className="flex items-baseline gap-3">
          <h2 className="display text-[15px]">{selected != null ? "Knowledge graph" : "Server hall"}</h2>
          <span className="label">{selected != null ? "entities and relations extracted from the paper" : working ? "pinging all servers…" : online.size ? `${online.size} of ${total} servers answered` : `${total} servers on standby`}</span>
        </div>
        <ul className="flex flex-wrap gap-2">
          {(Object.keys(ROOM) as Group[]).map((g) => (
            <li key={g} className="tag" style={{ color: ROOM[g].color, borderColor: `color-mix(in oklch, ${ROOM[g].color} 50%, transparent)` }}>{ROOM[g].name}</li>
          ))}
        </ul>
      </div>
      {selected != null && <PaperGraph paperId={selected} onPickPaper={onSelect} onAsk={onAsk} onBack={() => onSelect(null)} />}
      <div ref={stage} className={selected != null ? "hidden" : "relative min-h-0 flex-1"}>
        {!hall ? (
          <p className="absolute inset-0 grid place-items-center text-sm text-ink-3">Waiting for the knowledge graph…</p>
        ) : (
          <svg viewBox={`0 0 ${size.w} ${size.h}`} className="absolute inset-0 size-full" role="group">
            {hall.rooms.map((r, i) => (
              <motion.g key={r.group} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 + i * 0.12, duration: 0.6 }}>
                <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={14} fill={ROOM[r.group].color} fillOpacity={0.04} stroke={ROOM[r.group].color} strokeOpacity={0.45} strokeWidth={1.2} strokeDasharray="3 5" />
                <text x={r.x + 20} y={r.y + 25} fontSize={11} fontWeight={500} letterSpacing="0.08em" fontFamily="var(--font-mono)" fill={ROOM[r.group].color}>{(ROOM[r.group].tag + " · " + ROOM[r.group].name).toUpperCase()}</text>
                <text x={r.x + r.w - 20} y={r.y + 25} textAnchor="end" fontSize={11} fontFamily="var(--font-mono)" fill="var(--color-ink-3)">{r.count} servers</text>
              </motion.g>
            ))}
            <g fill="none">
              {hall.links.map((l, i) => {
                const a = hall.byId.get(l.s)!, b = hall.byId.get(l.t)!;
                const on = lit(l);
                const mx = (a.x! + b.x!) / 2, my = (a.y! + b.y!) / 2 - 0.16 * Math.abs(b.x! - a.x!) - 10;
                return (
                  <motion.path key={i} id={`${uid}-c${i}`} d={`M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`}
                    stroke={on ? ROOM[a.paper.group].color : "var(--color-line-2)"} strokeWidth={on ? 2 : 0.9}
                    initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: on ? 0.95 : shown != null || online.size ? 0.16 : 0.3 }}
                    transition={{ pathLength: { duration: 1, delay: 0.4 + (i % 30) * 0.02, ease: [0.16, 1, 0.3, 1] }, opacity: { duration: 0.3 } }} />
                );
              })}
            </g>
            {/* data packets only travel on cables that matter right now */}
            <g>
              {litLinks.slice(0, 36).map((l) => {
                const i = hall.links.indexOf(l);
                const color = ROOM[hall.byId.get(l.s)!.paper.group].color;
                return (
                  <circle key={`${i}-${shown ?? "x"}`} r={3.2} fill="var(--color-ink)" stroke={color} strokeWidth={1.6}>
                    <animateMotion dur={`${1.5 + (i % 5) * 0.25}s`} repeatCount="indefinite" begin={`${(i % 7) * 0.2}s`}><mpath href={`#${uid}-c${i}`} /></animateMotion>
                  </circle>
                );
              })}
            </g>
            <g>
              {hall.racks.map((rack, i) => {
                const isOn = online.has(rack.id), isFocus = rack.id === focus;
                return (
                  <RackUnit key={rack.id} rack={rack} order={i} online={isOn} focus={isFocus} hovered={hover === rack.id} pinging={working}
                    dim={(online.size > 0 || shown != null) && !isOn && !isFocus && hover !== rack.id && !(shown != null && hall.links.some((l) => (l.s === shown && l.t === rack.id) || (l.t === shown && l.s === rack.id)))}
                    onHover={setHover} onPick={onSelect} />
                );
              })}
            </g>
          </svg>
        )}
        <AnimatePresence>
          {shown != null && hall?.byId.get(shown) && (
            <motion.aside key={shown} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-none absolute bottom-3 left-4 max-w-[min(36rem,calc(100%-2rem))] rounded-lg border bg-hall/90 px-3.5 py-2 backdrop-blur"
              style={{ borderColor: ROOM[hall.byId.get(shown)!.paper.group].color }}>
              <p className="text-[13.5px] font-semibold leading-snug">{hall.byId.get(shown)!.paper.title}</p>
              <p className="mono mt-1 text-[11.5px] text-ink-3">server {shown} · {hall.byId.get(shown)!.paper.venue} · cited by {hall.byId.get(shown)!.cited} in the hall · click to open its graph</p>
            </motion.aside>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
