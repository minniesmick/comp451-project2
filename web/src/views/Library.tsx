import { useState } from "react";
import { go } from "../App";
import { GROUPS, groupOf, type Collection } from "../lib/collection";
import { GroupLabel } from "../ui";

export default function Library({ collection }: { collection: Collection }) {
  const [filter, setFilter] = useState("");
  const [group, setGroup] = useState("");
  const [hover, setHover] = useState<number | null>(null);
  const { papers, citedBy, cites } = collection;
  const cited = (id: number) => citedBy.get(id)?.length ?? 0;
  const match = papers.filter((p) => (!group || p.group === group) && `${p.title} ${p.authors} ${p.venue} ${p.year}`.toLowerCase().includes(filter.toLowerCase()));
  const sorted = [...match].sort((a, b) => cited(b.id) - cited(a.id) || a.year - b.year);
  const years = [...new Set(papers.map((p) => p.year))].sort();
  const most = Math.max(1, ...papers.map((p) => cited(p.id)));

  return (
    <div className="page">
      <div className="page-head">
        <h1>Paper library</h1>
        <input type="search" placeholder="Filter by title, author, venue or year…" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter papers" />
      </div>
      <div className="chips">
        <button aria-pressed={!group} onClick={() => setGroup("")}>All ({papers.length})</button>
        {GROUPS.map((g) => <button key={g.name} aria-pressed={group === g.name} onClick={() => setGroup(g.name)}><i className="dot" style={{ background: g.color }} />{g.short} ({papers.filter((p) => p.group === g.name).length})</button>)}
        <span className="muted small">Circle size: citations received in the collection</span>
      </div>

      <section className="card timeline">
        {GROUPS.map((g) => (
          <div key={g.name} className="lane">
            <span style={{ color: g.color }}>{g.short}</span>
            {years.map((year) => (
              <div key={year}>
                {match.filter((p) => p.year === year && p.group === g.name).map((p) => {
                  const size = 9 + Math.sqrt(cited(p.id)) * 6;
                  return <button key={p.id} aria-label={`${p.short}, ${p.year}`} title={`${p.short} · cited by ${cited(p.id)}`} data-on={hover === p.id}
                    style={{ width: size, height: size, background: g.color }} onClick={() => go(`paper/${p.id}`)} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)} />;
                })}
              </div>
            ))}
          </div>
        ))}
        <div className="lane axis"><span />{years.map((y) => <div key={y}>{y}</div>)}</div>
      </section>

      <table className="card papers">
        <thead><tr><th>Title and authors</th><th>Venue</th><th>Group</th><th>Cites</th><th>Cited by</th></tr></thead>
        <tbody>
          {sorted.map((p) => (
            <tr key={p.id} data-on={hover === p.id} onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)} onClick={() => go(`paper/${p.id}`)}>
              <td><a href={`#paper/${p.id}`}>{p.title}</a><small>{p.authors}</small></td>
              <td>{p.venue}</td>
              <td><GroupLabel paper={p} /></td>
              <td className="num">{cites.get(p.id)?.length ?? 0}</td>
              <td className="num"><span className="meter" style={{ width: (cited(p.id) / most) * 56, background: groupOf(p).color }} />{cited(p.id)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!sorted.length && <p className="muted">No paper matches “{filter}”.</p>}
    </div>
  );
}
