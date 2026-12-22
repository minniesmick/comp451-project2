import { ArrowRight, BarChart3, Check, CircleAlert, FileText, GitCompare, HelpCircle, Link2, Play, Search, Square, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { GROUPS, groupOf, type Collection } from "../lib/collection";
import type { Research, Turn } from "../lib/research";
import type { TraceCall } from "../types";
import { AnswerText, percent, secs } from "../ui";

const STARTERS = [
  { Icon: BarChart3, kind: "Count and rank", question: "Which datasets are used by the most papers?" },
  { Icon: Link2, kind: "Citations", question: "Which papers in the collection cite BERT?" },
  { Icon: GitCompare, kind: "Compare", question: "How do BERT and LUKE differ in how they represent entities?" },
  { Icon: Search, kind: "Explore topic", question: "I want to explore research papers about nested named entity recognition" },
  { Icon: FileText, kind: "Paper details", question: "Show me the details of the SciBERT paper" },
  { Icon: HelpCircle, kind: "Open research", question: "What limitations do authors report for biomedical NER models?" },
];

const AGENTS: Record<string, [string, string]> = {
  planner: ["Planner", "Reads the question and plans"],
  graph_query: ["Graph Query Agent", "Writes a read-only database query"],
  retriever: ["Retriever", "Searches passages and the graph"],
  answerer: ["Answer Writer", "Writes from the evidence"],
  verifier: ["Verifier", "Checks every sentence"],
};

export default function Ask({ collection, research }: { collection: Collection; research: Research }) {
  return research.turns.length ? <Conversation collection={collection} research={research} /> : <Home collection={collection} research={research} />;
}

function Composer({ research, compact }: { research: Research; compact?: boolean }) {
  const [text, setText] = useState("");
  const send = () => { if (text.trim() && !research.busy) { void research.ask(text); setText(""); } };
  return (
    <form className={`composer ${compact ? "compact" : ""}`} onSubmit={(e) => { e.preventDefault(); send(); }}>
      <textarea id="question" value={text} rows={compact ? 1 : 3} aria-label="Research question"
        placeholder={compact ? "Ask a follow-up; the conversation is remembered…" : "Ask about models, datasets, citations or limitations across the NER papers…"}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
      <div>
        {!compact && <span className="hint">Scope: the whole collection · Enter to ask, Shift + Enter for a new line</span>}
        {research.busy
          ? <button type="button" className="ghost" onClick={research.stop}><Square size={13} />Stop</button>
          : <button type="submit" className="primary" disabled={!text.trim()}>Ask<ArrowRight size={15} /></button>}
      </div>
    </form>
  );
}

function Home({ collection, research }: { collection: Collection; research: Research }) {
  const { insights, status, papers, demo } = collection;
  const evaluation = insights?.evaluation;
  return (
    <div className="home">
      <aside className="rail">
        <h2>Collection</h2>
        {GROUPS.map((g) => (
          <p key={g.name} className="split"><span><i className="dot" style={{ background: g.color }} />{g.short}</span><span>{papers.filter((p) => p.group === g.name).length}</span></p>
        ))}
        <p className="mono">{status?.chunks ?? "…"} passages<br />{status?.citations ?? "…"} citation links</p>
        {demo?.cached && (
          <>
            <h2>Instant replays</h2>
            {demo.questions.slice(-3).map((q) => <button key={q} className="replay" onClick={() => void research.ask(q, true)}><Play size={12} />{q}</button>)}
          </>
        )}
      </aside>
      <section className="hero">
        <h1>Ask questions your papers can prove.</h1>
        <p className="lead">Every claim is retrieved from the {papers.length || ""} NER papers on this machine, checked against its source, and linked to the exact passage.</p>
        <Composer research={research} />
        <div className="starters">
          {STARTERS.map(({ Icon, kind, question }, i) => (
            <button key={question} style={{ animationDelay: `${i * 60}ms` }} onClick={() => void research.ask(question)}>
              <Icon size={17} /><span><small>{kind}</small>{question}</span>
            </button>
          ))}
        </div>
        {evaluation && (
          <dl className="trust">
            <div><dt>Correct paper retrieved</dt><dd>{percent(evaluation.retrieved)}</dd></div>
            <div><dt>Verified sentences</dt><dd>{percent(evaluation.verified)}</dd></div>
            <div><dt>Citation precision and recall, {evaluation.citation_questions} questions</dt><dd>{percent(Math.min(evaluation.precision, evaluation.recall))}</dd></div>
            <div><dt>Median answer time</dt><dd>{secs(evaluation.median_seconds)}</dd></div>
            <p>Measured on a {evaluation.questions}-question test.</p>
          </dl>
        )}
      </section>
    </div>
  );
}

function Conversation({ collection, research }: { collection: Collection; research: Research }) {
  const [open, setOpen] = useState<{ turn: number; tab: "evidence" | "trace"; cite?: string } | null>(null);
  const turn = research.turns.find((t) => t.id === open?.turn);
  const end = useRef<HTMLDivElement>(null);
  const count = research.turns.length;
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [count]);
  return (
    <div className={`thread ${turn?.result ? "split-view" : ""}`}>
      <section className="turns">
        <button className="link" onClick={() => { setOpen(null); research.clear(); }}>New conversation</button>
        {research.turns.map((t) => <TurnCard key={t.id} turn={t} collection={collection} research={research} show={(tab, cite) => setOpen({ turn: t.id, tab, cite })} active={open?.turn === t.id ? open.cite : undefined} />)}
        <Composer research={research} compact />
        <div ref={end} />
      </section>
      {open && turn?.result && <Drawer turn={turn} open={open} setOpen={setOpen} collection={collection} />}
    </div>
  );
}

function TurnCard({ turn, collection, research, show, active }: { turn: Turn; collection: Collection; research: Research; show: (tab: "evidence" | "trace", cite?: string) => void; active?: string }) {
  const { result, steps } = turn;
  const running = !result && !turn.error && !turn.stopped;
  const planned = ["planner", ...(steps.find((s) => s.plan)?.plan?.agents ?? [])];
  const done = new Set(steps.map((s) => s.agent));
  const current = running ? planned.find((a) => !done.has(a)) ?? (done.has("verifier") ? "answerer" : undefined) : undefined;
  const [expanded, setExpanded] = useState(false);
  const verification = result?.verification;
  const total = steps.reduce((n, s) => n + s.seconds, 0);

  return (
    <article className="turn">
      <h2>{turn.question}</h2>
      {(running || steps.length > 0) && <div className="pipeline">
        {!running && (
          <button className="pipeline-summary" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <Check size={15} />{steps.length} agent steps in {secs(total)}{turn.replay && <span className="badge">replay</span>}<span className="link">{expanded ? "Hide" : "Show"} steps</span>
          </button>
        )}
        {(running || expanded) && (
          <ol>
            {steps.map((s, i) => (
              <li key={i} className="done"><Check size={14} /><b>{AGENTS[s.agent]?.[0] ?? s.agent}</b><span>{s.note}</span><time>{secs(s.seconds)}</time></li>
            ))}
            {current && <li className="now"><i className="pulse" /><b>{AGENTS[current]?.[0] ?? current}</b><span>{AGENTS[current]?.[1]}</span><time>…</time></li>}
            {running && planned.filter((a) => !done.has(a) && a !== current).map((a) => <li key={a} className="wait"><i /><b>{AGENTS[a]?.[0] ?? a}</b><span>Queued</span><time>—</time></li>)}
          </ol>
        )}
      </div>}

      {result?.table && result.table.rows.length > 0 && (
        <div className="table-wrap">
          <table className="compare">
            <thead><tr><th>From the knowledge graph</th>{result.table.columns.map((c) => (
              <th key={c.paper_id} style={{ borderTopColor: groupOf(c).color }}><a href={`#paper/${c.paper_id}`}>{c.short}</a><small>{c.year} · {groupOf(c).short}</small></th>
            ))}</tr></thead>
            <tbody>{result.table.rows.map((r) => (
              <tr key={r.label}><th>{r.label}</th>{r.cells.map((cell, i) => <td key={i}>{cell.length ? cell.map((v) => <span key={v} className="tag">{v}</span>) : <span className="muted">not found</span>}</td>)}</tr>
            ))}</tbody>
          </table>
          <p className="muted small">Extracted automatically by the local model, so entries can be rough.</p>
        </div>
      )}

      {turn.text ? (
        <AnswerText text={turn.text} caret={running} cite={(id) => (
          <button className="cite" aria-pressed={active === id} onClick={() => show("evidence", id)} disabled={!result}>{id}</button>
        )} />
      ) : running && <div className="skeleton"><span /><span /><span /></div>}

      {running && turn.text && <p className="warn small">Draft, not verified yet.</p>}
      {turn.stopped && <p className="warn small">Stopped. This draft was not verified. <button className="link" onClick={() => void research.ask(turn.question, turn.replay)}>Ask again</button></p>}
      {turn.error && (
        <p className="notice" role="alert"><CircleAlert size={16} /><span>{turn.error}<br />Check that Neo4j and Ollama run (<code>python -m paperagents doctor</code>).</span><button className="ghost" onClick={() => void research.ask(turn.question, turn.replay)}>Retry</button></p>
      )}

      {result && (
        <footer>
          {verification && (verification.checked > 0 ? (
            <span className={`seal ${verification.unsupported.length ? "partial" : ""}`}><Check size={15} />{verification.supported} of {verification.checked} sentences supported{verification.removed ? `, ${verification.removed} removed` : ""}</span>
          ) : null)}
          <button className="ghost" onClick={() => show("evidence")}>Evidence ({result.citations.length})</button>
          <button className="ghost" onClick={() => show("trace")}>Trace</button>
          {result.items.length > 0 && (
            <div className="chips">{result.items.slice(0, 16).map((item) => (
              <a key={item.paper_id} href={`#paper/${item.paper_id}`}><i className="dot" style={{ background: groupOf(collection.byId.get(item.paper_id)).color }} />{collection.byId.get(item.paper_id)?.short ?? item.title}</a>
            ))}</div>
          )}
        </footer>
      )}
    </article>
  );
}

function callText(call: TraceCall): { head: string; body: string } {
  const c = call as TraceCall & { query?: string; ms?: number; rows?: number; model?: string; tokens?: number; json?: boolean; hits?: { paper_id: number; score: number }[] };
  const took = typeof c.ms === "number" ? ` · ${secs(c.ms / 1000)}` : "";
  if (c.kind === "cypher") return { head: `Database query · ${c.rows} rows${took}`, body: c.query ?? "" };
  if (c.kind === "search") return { head: `Hybrid search · ${c.query}`, body: (c.hits ?? []).map((h) => `paper ${h.paper_id}  score ${h.score}`).join("\n") };
  return { head: `Model call${c.json ? " (structured)" : ""}${took}`, body: `${c.model}${c.tokens ? ` · ${c.tokens} tokens` : ""}` };
}

function Drawer({ turn, open, setOpen, collection }: { turn: Turn; open: { turn: number; tab: "evidence" | "trace"; cite?: string }; setOpen: (v: typeof open | null) => void; collection: Collection }) {
  const result = turn.result!;
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.querySelector('[data-on="true"]')?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [open.cite, open.tab]);
  const steps = result.under_the_hood?.steps ?? turn.steps;
  const total = steps.reduce((n, s) => n + s.seconds, 0) || 1;
  let start = 0;
  return (
    <aside className="drawer">
      <div className="tabs">
        <button aria-pressed={open.tab === "evidence"} onClick={() => setOpen({ ...open, tab: "evidence" })}>Evidence ({result.citations.length})</button>
        <button aria-pressed={open.tab === "trace"} onClick={() => setOpen({ ...open, tab: "trace" })}>Trace</button>
        <button className="icon" onClick={() => setOpen(null)} aria-label="Close"><X size={15} /></button>
      </div>
      <div className="drawer-body" ref={list}>
        {open.tab === "evidence" ? (
          result.citations.length === 0 ? <p className="muted">This answer lists database records directly; open Trace to see the query.</p> :
          result.citations.map((c) => (
            <article key={c.id} data-on={open.cite === c.id}>
              <header><span className="mono">{c.id}</span><span className="kind">{c.paper_id === null ? "Graph fact" : "Passage"}</span>
                {c.paper_id !== null && <span className="muted small">{groupOf(collection.byId.get(c.paper_id)).short} · {c.year}</span>}</header>
              <h3>{c.paper_id === null ? "Knowledge graph" : <a href={`#paper/${c.paper_id}`}>{c.paper}</a>}</h3>
              <p>{c.passage}</p>
            </article>
          ))
        ) : (
          <>
            <div className="waterfall">
              {steps.map((s, i) => {
                const left = (start / total) * 100;
                start += s.seconds;
                return (
                  <div key={i}><span>{AGENTS[s.agent]?.[0] ?? s.agent}</span>
                    <span className="track"><b className={`bar ${s.agent}`} style={{ left: `${left}%`, width: `${Math.max(1, (s.seconds / total) * 100)}%` }} /></span>
                    <time>{secs(s.seconds)}</time></div>
                );
              })}
              <div><span><strong>Total</strong></span><span /><time>{secs(total)}</time></div>
            </div>
            {(result.under_the_hood?.calls ?? []).map((call, i) => {
              const { head, body } = callText(call);
              return <details key={i}><summary>{head}</summary><pre>{body}</pre></details>;
            })}
          </>
        )}
      </div>
    </aside>
  );
}
