import { useState } from "react";
import { go } from "../App";
import { GROUPS, groupOf, type Collection } from "../lib/collection";

const W = 900, H = 640, CX = W / 2, CY = H / 2;

/** One paper in the middle, the papers that cite it (or that it cites) in one sector per topic group. No force layout, so no hairball. */
export default function Graph({ focus, collection }: { focus?: number; collection: Collection }) {
  const { papers, byId, cites, citedBy } = collection;
  const [direction, setDirection] = useState<"citedBy" | "cites">("citedBy");
  const [hover, setHover] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const count = (id: number) => citedBy.get(id)?.length ?? 0;
  const hub = byId.get(focus ?? 0) ?? [...papers].sort((a, b) => count(b.id) - count(a.id))[0];
  if (!hub) return <div className="page"><p className="muted">Loading the citation graph…</p></div>;

  const around = ((direction === "citedBy" ? citedBy : cites).get(hub.id) ?? []).map((id) => byId.get(id)!)
    .sort((a, b) => GROUPS.findIndex((g) => g.name === a.group) - GROUPS.findIndex((g) => g.name === b.group) || a.year - b.year);
  // one empty slot between two groups keeps the sectors apart
  const groups = GROUPS.filter((g) => around.some((p) => p.group === g.name));
  const slots = around.length + (groups.length > 1 ? groups.length : 0);
  let slot = 0, last = "";
  const nodes = around.map((paper, i) => {
    if (i > 0 && paper.group !== last) slot += 1;
    last = paper.group;
    const angle = -Math.PI * 0.8 + (slot++ / Math.max(1, slots)) * Math.PI * 2;
    const reach = i % 2 ? 0.82 : 1;
    return { paper, x: CX + Math.cos(angle) * 330 * reach, y: CY + Math.sin(angle) * 250 * reach, r: 7 + Math.sqrt(count(paper.id)) * 3.2, delay: i * 35 };
  });
  const found = query ? papers.filter((p) => `${p.short} ${p.title}`.toLowerCase().includes(query.toLowerCase())).slice(0, 6) : [];
  const shown = hover ? byId.get(hover)! : hub;

  return (
    <div className="graph-page">
      <aside className="card">
        <label>Find a paper<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="BERT, LUKE, SciBERT…" /></label>
        {found.map((p) => <button key={p.id} className="link" onClick={() => go(`graph/${p.id}`)}>{p.short}</button>)}
        <div className="chips">
          <button aria-pressed={direction === "citedBy"} onClick={() => setDirection("citedBy")}>Cited by</button>
          <button aria-pressed={direction === "cites"} onClick={() => setDirection("cites")}>Cites</button>
        </div>
        {GROUPS.map((g) => <p key={g.name} className="split"><span><i className="dot" style={{ background: g.color }} />{g.short}</span><span>{around.filter((p) => p.group === g.name).length}</span></p>)}
        <p className="muted small">Circle size: citations received inside the collection. Select a paper to put it in the middle.</p>
      </aside>

      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={`Citation network of ${hub.short}`} key={`${hub.id}-${direction}`}>
        {nodes.map((n) => <line key={n.paper.id} className="edge" data-on={hover === n.paper.id} x1={CX} y1={CY} x2={n.x} y2={n.y} style={{ stroke: groupOf(n.paper).color, animationDelay: `${n.delay}ms` }} />)}
        {nodes.map((n) => (
          <g key={n.paper.id} className="node" tabIndex={0} role="button" aria-label={n.paper.short} style={{ animationDelay: `${n.delay}ms`, transformOrigin: `${n.x}px ${n.y}px` }}
            onClick={() => go(`graph/${n.paper.id}`)} onKeyDown={(e) => e.key === "Enter" && go(`graph/${n.paper.id}`)}
            onMouseEnter={() => setHover(n.paper.id)} onMouseLeave={() => setHover(null)}>
            <circle cx={n.x} cy={n.y} r={n.r} fill={groupOf(n.paper).color} />
            <text x={n.x} y={n.y + n.r + 15}>{n.paper.short}</text>
          </g>
        ))}
        <g className="hub">
          <circle cx={CX} cy={CY} r={60} />
          <text x={CX} y={CY}>{hub.short.length > 14 ? hub.short.slice(0, 13) + "…" : hub.short}</text>
          <text x={CX} y={CY + 22} className="sub">{around.length} {direction === "citedBy" ? "citing" : "cited"}</text>
        </g>
      </svg>

      <aside className="card">
        <p className="muted small"><i className="dot" style={{ background: groupOf(shown).color }} />{groupOf(shown).short}</p>
        <h2>{shown.title}</h2>
        <p className="small">{shown.authors} · {shown.venue}</p>
        <dl className="figures"><div><dd>{count(shown.id)}</dd><dt>cited by</dt></div><div><dd>{cites.get(shown.id)?.length ?? 0}</dd><dt>cites</dt></div></dl>
        <a href={`#paper/${shown.id}`}>Open paper detail</a>
        {!around.length && <p className="muted">{direction === "citedBy" ? "No paper in the collection cites it." : "It cites no paper of the collection."}</p>}
      </aside>
    </div>
  );
}
