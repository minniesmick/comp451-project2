import { ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../api";
import { go } from "../App";
import { groupOf, type Collection } from "../lib/collection";
import type { Research } from "../lib/research";
import type { EntityPaper, PaperGraphResponse } from "../types";

export const ENTITY_TYPES: Record<string, [string, string]> = {
  ModelArchitecture: ["Models", "var(--general)"],
  ResearchMethod: ["Methods", "var(--bio)"],
  Dataset: ["Datasets", "var(--data)"],
  ResearchTask: ["Tasks", "var(--nested)"],
  EvaluationMetric: ["Metrics", "var(--metric)"],
  ExperimentalResult: ["Results", "var(--ink2)"],
  ResearchLimitation: ["Limitations", "var(--danger)"],
};

export default function PaperPage({ id, collection, research }: { id: number; collection: Collection; research: Research }) {
  const [graph, setGraph] = useState<PaperGraphResponse | null>(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<{ id: string; name: string; papers?: EntityPaper[] } | null>(null);
  const paper = collection.byId.get(id);

  useEffect(() => {
    const stop = new AbortController();
    api.paperGraph(id, stop.signal).then(setGraph).catch((e: Error) => { if (!stop.signal.aborted) setError(e.message); });
    return () => stop.abort();
  }, [id]);

  const pick = (entity: string, name: string) => {
    setPicked({ id: entity, name });
    api.entityPapers(entity).then((papers) => setPicked((p) => (p?.id === entity ? { ...p, papers } : p))).catch(() => setPicked(null));
  };

  if (!paper) return <div className="page"><p className="muted">{collection.papers.length ? "There is no paper with this number." : "Loading…"}</p></div>;
  const url = graph?.paper.url;
  const cites = collection.cites.get(id) ?? [], citedBy = collection.citedBy.get(id) ?? [];
  const counts = collection.papers.map((p) => ({ id: p.id, n: collection.citedBy.get(p.id)?.length ?? 0 })).sort((a, b) => b.n - a.n);
  const links = (ids: number[]) => ids.length ? ids.map((i) => collection.byId.get(i)!).map((p) => (
    <a key={p.id} className="paper-link" href={`#paper/${p.id}`}><i className="dot" style={{ background: groupOf(p).color }} /><span>{p.short}<small>{p.venue}</small></span></a>
  )) : <p className="muted">None in the collection.</p>;

  return (
    <div className="page detail">
      <section>
        <p className="muted small"><a href="#library">Library</a> / {groupOf(paper).short} / {paper.venue}</p>
        <h1>{paper.title}</h1>
        <p>{paper.authors} · {paper.venue}</p>
        <div className="actions">
          <button className="primary" disabled={research.busy} onClick={() => { void research.ask(`Show me the details of the paper "${paper.title}"`); go("ask"); }}>Ask about this paper</button>
          <button className="ghost" onClick={() => go(`graph/${paper.id}`)}>Explore in graph</button>
          {url && <a className="ghost" href={url} target="_blank" rel="noreferrer">PDF<ExternalLink size={13} /></a>}
        </div>

        {error && <p className="notice" role="alert">The graph of this paper could not be loaded: {error}</p>}
        {!graph && !error && <div className="skeleton"><span /><span /><span /></div>}
        {graph && Object.entries(ENTITY_TYPES).map(([type, [label, color]]) => {
          const nodes = graph.nodes.filter((n) => n.type === type);
          return nodes.length > 0 && (
            <div key={type} className="entities">
              <h3 style={{ color }}>{label}</h3>
              <div>{nodes.map((n) => <button key={n.id} className="tag" aria-pressed={picked?.id === n.id} onClick={() => pick(n.id, n.name)}>{n.name}{n.value && !n.name.includes(n.value) ? ` (${n.value})` : ""}</button>)}</div>
            </div>
          );
        })}
        {graph && graph.links.length > 0 && (
          <div className="entities">
            <h3>Relations</h3>
            <ul className="relations">
              {graph.links.map((link) => {
                const [from, to] = [link.s, link.t].map((end) => graph.nodes.find((n) => n.id === end));
                return from && to && (
                  <li key={`${link.s}-${link.type}-${link.t}`}>
                    <button className="tag" onClick={() => pick(from.id, from.name)}>{from.name}</button>
                    <span>{link.type.replaceAll("_", " ").toLowerCase()}</span>
                    <button className="tag" onClick={() => pick(to.id, to.name)}>{to.name}</button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {picked && (
          <div className="card shared">
            <h3>Papers that mention “{picked.name}”</h3>
            {picked.papers ? <div className="chips">{picked.papers.map((p) => <a key={p.id} href={`#paper/${p.id}`}><i className="dot" style={{ background: groupOf(p).color }} />{p.short}</a>)}</div> : <p className="muted">Looking…</p>}
          </div>
        )}
        <div className="bars" role="img" aria-label={`Citations received: ${citedBy.length}`}>
          <p className="small muted">Citations received, all {counts.length} papers. This paper is marked.</p>
          <div>{counts.map((c) => <span key={c.id} data-on={c.id === id} title={`${collection.byId.get(c.id)?.short}: ${c.n}`} style={{ height: 4 + (c.n / Math.max(1, counts[0].n)) * 60 }} onClick={() => go(`paper/${c.id}`)} />)}</div>
        </div>
      </section>
      <aside>
        <dl className="card figures"><div><dd>{cites.length}</dd><dt>cites in collection</dt></div><div><dd>{citedBy.length}</dd><dt>cited by in collection</dt></div></dl>
        <h2>Cites</h2>{links(cites)}
        <h2>Cited by</h2>{links(citedBy)}
      </aside>
    </div>
  );
}
