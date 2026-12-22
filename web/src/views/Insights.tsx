import { go } from "../App";
import { GROUPS, groupOf, type Collection } from "../lib/collection";
import { percent, secs } from "../ui";
import { ENTITY_TYPES } from "./PaperPage";

function Bars({ rows }: { rows: { label: string; value: number; color: string; onClick?: () => void }[] }) {
  const most = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="rank">
      {rows.map((r, i) => (
        <button key={r.label} onClick={r.onClick} disabled={!r.onClick}>
          <span>{r.label}</span><span><b style={{ width: `${(r.value / most) * 100}%`, background: r.color, animationDelay: `${i * 40}ms` }} /></span><span>{r.value}</span>
        </button>
      ))}
    </div>
  );
}

export default function Insights({ collection }: { collection: Collection }) {
  const { papers, citedBy, insights } = collection;
  const years = [...new Set(papers.map((p) => p.year))].sort();
  const perYear = Math.max(1, ...years.map((y) => papers.filter((p) => p.year === y).length));
  const evaluation = insights?.evaluation;
  const flow = [["Planner", "intent and subtasks"], ["Graph Query Agent", "counting questions only"], ["Retriever", "passages and graph facts"], ["Answer Writer", "writes with citations"], ["Verifier", "checks each sentence"]];

  return (
    <div className="page insights">
      <h1>Insights</h1>
      <section className="card wide">
        <h2>How an answer is built</h2>
        <div className="flow">{flow.map(([name, what], i) => <div key={name} style={{ animationDelay: `${i * 80}ms` }}><b>{name}</b><small>{what}</small></div>)}</div>
        <p className="muted small">Agents run one after another. An unsupported sentence goes back to the Answer Writer once, then it is removed. Nothing leaves this machine.</p>
      </section>

      {evaluation && (
        <section className="card wide figures">
          <div><dd>{percent(evaluation.retrieved)}</dd><dt>correct paper retrieved</dt></div>
          <div><dd>{percent(evaluation.verified)}</dd><dt>sentences verified</dt></div>
          <div><dd>{percent(evaluation.precision)} / {percent(evaluation.recall)}</dd><dt>citation precision / recall ({evaluation.citation_questions} questions)</dt></div>
          <div><dd>{secs(evaluation.median_seconds)}</dd><dt>median answer time</dt></div>
          <div><dd>{evaluation.questions}</dd><dt>test questions</dt></div>
        </section>
      )}

      <section className="card">
        <h2>Most cited in the collection</h2>
        <Bars rows={[...papers].map((p) => ({ label: p.short, value: citedBy.get(p.id)?.length ?? 0, color: groupOf(p).color, onClick: () => go(`paper/${p.id}`) })).sort((a, b) => b.value - a.value).slice(0, 8)} />
      </section>
      <section className="card">
        <h2>Datasets by number of papers</h2>
        <Bars rows={(insights?.datasets ?? []).map((d) => ({ label: d.name, value: d.papers, color: "var(--data)" }))} />
        <p className="muted small">A mention in the text, not necessarily an evaluation. Spelling variants are separate entries.</p>
      </section>
      <section className="card">
        <h2>Papers by publication year</h2>
        <div className="columns">
          {years.map((year) => (
            <div key={year}>
              <div>{GROUPS.map((g) => { const n = papers.filter((p) => p.year === year && p.group === g.name).length; return n > 0 && <span key={g.name} title={`${g.short}: ${n}`} style={{ height: (n / perYear) * 160, background: g.color }} />; })}</div>
              <small>{year}</small>
            </div>
          ))}
        </div>
      </section>
      <section className="card">
        <h2>What the knowledge graph holds</h2>
        <Bars rows={(insights?.entity_types ?? []).map((t) => ({ label: ENTITY_TYPES[t.type]?.[0] ?? t.type, value: t.count, color: ENTITY_TYPES[t.type]?.[1] ?? "var(--accent)" }))} />
      </section>
      {insights && insights.runs.length > 0 && (
        <section className="card wide">
          <h2>Where the time goes</h2>
          <p className="muted small">Recorded demo runs, seconds per agent.</p>
          {insights.runs.map((run) => {
            const total = run.steps.reduce((n, s) => n + s.seconds, 0);
            const most = Math.max(1, ...insights.runs.map((r) => r.steps.reduce((n, s) => n + s.seconds, 0)));
            return (
              <div key={run.question} className="latency">
                <span title={run.question}>{run.question}</span>
                <span style={{ width: `${(total / most) * 100}%` }}>{run.steps.map((s, i) => <b key={i} className={s.agent} title={`${s.agent}: ${secs(s.seconds)}`} style={{ flexGrow: s.seconds }} />)}</span>
                <time>{secs(total)}</time>
              </div>
            );
          })}
          <p className="legend">{[["planner", "Planner"], ["graph_query", "Graph Query"], ["retriever", "Retriever"], ["answerer", "Answer Writer"], ["verifier", "Verifier"]].map(([k, l]) => <span key={k}><i className={`dot ${k}`} />{l}</span>)}</p>
        </section>
      )}
    </div>
  );
}
