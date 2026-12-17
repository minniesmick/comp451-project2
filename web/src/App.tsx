import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  CircleAlert,
  Command,
  Database,
  ExternalLink,
  Library,
  LoaderCircle,
  Orbit,
  Play,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Waypoints,
  X,
} from "lucide-react";
import { api } from "./api";
import type {
  AgentStep,
  AskEvent,
  Citation,
  CitationLink,
  DemoInfo,
  EntityPaper,
  GraphQuery,
  Paper,
  PaperDetailResponse,
  PaperGraphResponse,
  ResearchPlan,
  SearchItem,
  ServiceStatus,
  TraceCall,
  Verification,
} from "./types";

const ConstellationGraph = lazy(() =>
  import("./components/ConstellationGraph").then(({ ConstellationGraph: Component }) => ({ default: Component })),
);

type View = "workspace" | "library";
type MessageStatus = "streaming" | "complete" | "error";

interface ConversationMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  status?: MessageStatus;
  error?: string;
  steps?: AgentStep[];
  citations?: Citation[];
  items?: SearchItem[];
  verification?: Verification;
  plan?: ResearchPlan;
  graphQuery?: GraphQuery;
  trace?: { steps: AgentStep[]; calls: TraceCall[] };
  resetCount?: number;
}

interface EntitySelection {
  id: string;
  name: string;
  type: string;
}

function messageFromError(error: unknown): string {
  return error instanceof Error ? error.message : "An unexpected error occurred.";
}

function groupLabel(group: string): string {
  if (group.startsWith("General")) return "General NER";
  return group;
}

function groupClass(group: string): string {
  if (group.startsWith("General")) return "general";
  if (group.startsWith("Nested")) return "nested";
  if (group.startsWith("Biomedical")) return "biomedical";
  return "other";
}

function agentLabel(agent: string): string {
  const names: Record<string, string> = {
    planner: "Planner",
    graph_query: "Graph query",
    retriever: "Retriever",
    answerer: "Answerer",
    verifier: "Verifier",
  };
  return names[agent.toLowerCase()] ?? agent;
}

function getLastAssistant(messages: ConversationMessage[]): ConversationMessage | undefined {
  return [...messages].reverse().find((message) => message.role === "assistant");
}

function StatusIndicator({
  name,
  connected,
  checking,
}: {
  name: string;
  connected: boolean;
  checking: boolean;
}) {
  return (
    <span className={`service-indicator ${connected ? "is-connected" : checking ? "is-checking" : "is-disconnected"}`}>
      <span className="service-dot" aria-hidden="true" />
      <span>{name}</span>
      <span className="service-state">{connected ? "Ready" : checking ? "Checking" : "Offline"}</span>
    </span>
  );
}

function AgentTrace({ steps, streaming }: { steps: AgentStep[]; streaming: boolean }) {
  if (steps.length === 0 && !streaming) return null;

  const plan = steps.find((step) => step.plan)?.plan;
  const usesGraphQuery = plan?.agents.includes("graph_query") || steps.some((step) => step.agent === "graph_query");
  const agents = ["planner", ...(usesGraphQuery ? ["graph_query"] : []), "retriever", "answerer", "verifier"];
  const completedAgents = new Set(steps.map((step) => step.agent.toLowerCase()));
  const nextAgent = agents.find((agent) => !completedAgents.has(agent));
  return (
    <div className="agent-trace" aria-label="Research workflow">
      {agents.map((agent) => {
        const step = steps.find((candidate) => candidate.agent.toLowerCase() === agent);
        const active = streaming && nextAgent === agent;
        const complete = Boolean(step);
        return (
          <div
            className={`agent-step ${complete ? "is-complete" : ""} ${active ? "is-active" : ""}`}
            key={agent}
            title={step?.note}
          >
            <span className="agent-step-mark" aria-hidden="true">
              {complete ? <Check size={12} /> : active ? <LoaderCircle size={12} className="spin" /> : <span />}
            </span>
            <span>{agentLabel(agent)}</span>
          </div>
        );
      })}
    </div>
  );
}

function EvidenceAnswer({
  text,
  citations,
  onOpenCitation,
}: {
  text: string;
  citations: Citation[];
  onOpenCitation: (citation: Citation) => void;
}) {
  const parts = text.split(/(\[E\d+\])/g);
  const citationById = new Map(citations.map((citation) => [citation.id, citation]));

  return (
    <div className="answer-copy">
      {parts.map((part, index) => {
        const citation = citationById.get(part.slice(1, -1));
        if (part.startsWith("[E") && citation) {
          return (
            <button
              className="inline-citation"
              type="button"
              key={`${part}-${index}`}
              onClick={() => onOpenCitation(citation)}
              aria-label={`Open ${citation.id}, ${citation.paper ?? "knowledge graph result"}`}
            >
              {part}
            </button>
          );
        }
        return <span key={`${index}-${part}`}>{renderEmphasis(part)}</span>;
      })}
    </div>
  );
}

/** Renders the Markdown emphasis the agents write (**bold**, *italic*) instead of showing the asterisks. */
function renderEmphasis(text: string) {
  return text.split(/(\*\*[^*\n]+?\*\*|\*[^*\s][^*\n]*?\*)/g).map((piece, index) => {
    if (piece.length > 4 && piece.startsWith("**") && piece.endsWith("**")) {
      return <strong key={index}>{piece.slice(2, -2)}</strong>;
    }
    if (piece.length > 2 && piece.startsWith("*") && piece.endsWith("*")) {
      return <em key={index}>{piece.slice(1, -1)}</em>;
    }
    return piece;
  });
}

function CitationSources({
  citations,
  onOpenCitation,
}: {
  citations: Citation[];
  onOpenCitation: (citation: Citation) => void;
}) {
  if (citations.length === 0) return null;
  return (
    <details className="evidence-disclosure">
      <summary>
        <span>Evidence passages</span>
        <span className="disclosure-count">{citations.length}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </summary>
      <div className="evidence-list">
        {citations.map((citation) => (
          <article className="evidence-item" key={`${citation.id}-${citation.paper_id ?? "graph"}`}>
            <div className="evidence-item-heading">
              <span className="evidence-key">{citation.id}</span>
              {citation.paper_id === null ? (
                <span className="evidence-paper-link">{citation.paper ?? "Knowledge graph"}</span>
              ) : (
                <button
                  type="button"
                  className="evidence-paper-link"
                  onClick={() => onOpenCitation(citation)}
                >
                  {citation.paper}
                  <ArrowUpRight size={13} aria-hidden="true" />
                </button>
              )}
            </div>
            <p>{citation.passage}</p>
          </article>
        ))}
      </div>
    </details>
  );
}

function ResearchTrail({
  plan,
  graphQuery,
  verification,
  trace,
}: {
  plan?: ResearchPlan;
  graphQuery?: GraphQuery;
  verification?: Verification;
  trace?: ConversationMessage["trace"];
}) {
  if (!plan && !graphQuery && !verification && !trace) return null;
  return (
    <details className="research-trail">
      <summary>
        <span>Research trail</span>
        <ChevronDown size={15} aria-hidden="true" />
      </summary>
      <div className="trail-content">
        {plan && (
          <section>
            <h4>{plan.intent.replaceAll("_", " ")} plan</h4>
            <p>{plan.topic}</p>
            <ul>
              {plan.subtasks.map((task) => <li key={task}>{task}</li>)}
            </ul>
          </section>
        )}
        {graphQuery?.cypher && (
          <section className="graph-query-note">
            <h4>Generated graph query</h4>
            <p>{graphQuery.rows.length} row{graphQuery.rows.length === 1 ? "" : "s"} from the knowledge graph</p>
            <pre>{graphQuery.cypher}</pre>
          </section>
        )}
        {verification && (
          <section className="verification-note">
            <h4><ShieldCheck size={15} aria-hidden="true" /> Evidence check</h4>
            <p>
              {verification.supported} of {verification.checked} claims supported
              {verification.removed ? ` · ${verification.removed} unsupported claim removed` : ""}
            </p>
            {verification.unsupported.length > 0 && (
              <ul>
                {verification.unsupported.map((claim) => <li key={claim}>{claim}</li>)}
              </ul>
            )}
          </section>
        )}
        {trace && (
          <details className="trace-data">
            <summary>{trace.calls.length} recorded API and model calls</summary>
            <pre>{JSON.stringify(trace.calls, null, 2)}</pre>
          </details>
        )}
      </div>
    </details>
  );
}

function AssistantResponse({
  message,
  onOpenCitation,
  onSelectPaper,
}: {
  message: ConversationMessage;
  onOpenCitation: (citation: Citation) => void;
  onSelectPaper: (paperId: number) => void;
}) {
  const citations = message.citations ?? [];
  const items = message.items ?? [];

  return (
    <article className={`assistant-response ${message.status === "error" ? "has-error" : ""}`}>
      <AgentTrace steps={message.steps ?? []} streaming={message.status === "streaming"} />
      {message.resetCount ? (
        <p className="revision-note" role="status">
          The verifier requested a revision. The earlier draft was replaced.
        </p>
      ) : null}
      {message.status === "error" ? (
        <div className="inline-error" role="alert">
          <CircleAlert size={16} aria-hidden="true" />
          <span>{message.error ?? "The answer could not be completed."}</span>
        </div>
      ) : (
        <EvidenceAnswer text={message.text} citations={citations} onOpenCitation={onOpenCitation} />
      )}
      {items.length > 0 && (
        <section className="related-papers">
          <h3>Related papers from this collection</h3>
          <ul>
            {items.map((item) => (
              <li key={`${item.paper_id}-${item.title}`}>
                <button type="button" onClick={() => onSelectPaper(item.paper_id)}>
                  <span className="related-paper-year">{item.year}</span>
                  <span>{item.title}</span>
                  {item.venue && <span className="related-paper-venue">{item.venue}</span>}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {message.status === "complete" && (
        <>
          <CitationSources citations={citations} onOpenCitation={onOpenCitation} />
          <ResearchTrail plan={message.plan} graphQuery={message.graphQuery} verification={message.verification} trace={message.trace} />
        </>
      )}
      {message.status === "streaming" && (
        <p className="streaming-caption" role="status" aria-live="polite">
          {message.text ? "Writing from retrieved evidence…" : "Following the evidence trail…"}
        </p>
      )}
    </article>
  );
}

function PaperButtons({
  papers,
  selectedPaperId,
  onSelectPaper,
  compact = false,
}: {
  papers: Paper[];
  selectedPaperId: number | null;
  onSelectPaper: (paperId: number) => void;
  compact?: boolean;
}) {
  if (papers.length === 0) {
    return <p className="empty-note">No paper records are available from the local API.</p>;
  }
  return (
    <ul className={`paper-index ${compact ? "is-compact" : ""}`}>
      {papers.map((paper) => (
        <li key={paper.id}>
          <button
            type="button"
            className={`paper-index-button ${selectedPaperId === paper.id ? "is-selected" : ""}`}
            aria-pressed={selectedPaperId === paper.id}
            onClick={() => onSelectPaper(paper.id)}
          >
            <span className={`paper-index-mark ${groupClass(paper.group)}`} aria-hidden="true" />
            <span className="paper-index-copy">
              <span className="paper-index-meta">{paper.year} · {paper.short}</span>
              <span className="paper-index-title">{paper.title}</span>
            </span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}

function PaperDetailPanel({
  paperId,
  detail,
  paperGraph,
  loading,
  detailError,
  graphError,
  selectedEntity,
  entityPapers,
  entityLoading,
  entityError,
  onSelectPaper,
  onSelectEntity,
  onClearEntity,
}: {
  paperId: number | null;
  detail: PaperDetailResponse | null;
  paperGraph: PaperGraphResponse | null;
  loading: boolean;
  detailError: string | null;
  graphError: string | null;
  selectedEntity: EntitySelection | null;
  entityPapers: EntityPaper[] | null;
  entityLoading: boolean;
  entityError: string | null;
  onSelectPaper: (paperId: number) => void;
  onSelectEntity: (entity: EntitySelection) => void;
  onClearEntity: () => void;
}) {
  if (paperId === null) {
    return (
      <div className="paper-detail-empty">
        <Orbit size={20} aria-hidden="true" />
        <p>Select a paper node to open its citation and entity record.</p>
      </div>
    );
  }
  if (loading) {
    return <p className="detail-loading" role="status"><LoaderCircle className="spin" size={16} /> Loading paper record…</p>;
  }
  if (detailError) {
    return <p className="detail-error" role="alert">{detailError}</p>;
  }
  if (!detail) return null;

  const relatedEntities = new Map<string, PaperGraphResponse["nodes"]>();
  for (const node of paperGraph?.nodes ?? []) {
    const nodes = relatedEntities.get(node.type) ?? [];
    nodes.push(node);
    relatedEntities.set(node.type, nodes);
  }

  return (
    <div className="paper-detail">
      <div className="paper-detail-heading">
        <div>
          <p className="paper-detail-meta">{detail.paper.short} · {detail.paper.year} · {detail.paper.venue}</p>
          <h3>{detail.paper.title}</h3>
          <p className="paper-authors">{detail.paper.authors}</p>
        </div>
        {detail.paper.url && (
          <a
            className="paper-external-link"
            href={detail.paper.url}
            target="_blank"
            rel="noreferrer"
            aria-label={`Open source for ${detail.paper.title}`}
          >
            <ExternalLink size={16} aria-hidden="true" />
          </a>
        )}
      </div>

      <div className="citation-pairs">
        <section>
          <h4>Cites in collection <span>{detail.cites.length}</span></h4>
          {detail.cites.length ? (
            <ul>
              {detail.cites.map((paper) => (
                <li key={paper.id}>
                  <button type="button" onClick={() => onSelectPaper(paper.id)}>
                    <span>{paper.title}</span><ArrowUpRight size={13} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : <p>No in-collection references returned.</p>}
        </section>
        <section>
          <h4>Cited by <span>{detail.cited_by.length}</span></h4>
          {detail.cited_by.length ? (
            <ul>
              {detail.cited_by.map((paper) => (
                <li key={paper.id}>
                  <button type="button" onClick={() => onSelectPaper(paper.id)}>
                    <span>{paper.title}</span><ArrowUpRight size={13} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : <p>No in-collection citations returned.</p>}
        </section>
      </div>

      <details className="entity-explorer">
        <summary>
          <span>Entities and graph facts</span>
          <span className="disclosure-count">{paperGraph?.nodes.length ?? 0}</span>
          <ChevronDown size={15} aria-hidden="true" />
        </summary>
        {graphError ? (
          <p className="detail-error" role="alert">{graphError}</p>
        ) : !paperGraph ? (
          <p className="empty-note">The entity graph is not available for this paper.</p>
        ) : paperGraph.nodes.length === 0 ? (
          <p className="empty-note">No extracted entities were returned for this paper.</p>
        ) : (
          <div className="entity-groups">
            {[...relatedEntities.entries()].map(([type, nodes]) => (
              <section key={type}>
                <h4>{type.replace(/([a-z])([A-Z])/g, "$1 $2")}</h4>
                <div className="entity-list">
                  {nodes.map((node) => {
                    const selected = selectedEntity?.id === node.id;
                    const relationCount = paperGraph.links.filter((link) => link.s === node.id || link.t === node.id).length;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        className={`entity-chip ${selected ? "is-selected" : ""}`}
                        aria-pressed={selected}
                        onClick={() => selected ? onClearEntity() : onSelectEntity({ id: node.id, name: node.name, type: node.type })}
                      >
                        <span>{node.name}</span>
                        <span className="entity-mentions">{node.mentions} mentions · {relationCount} links</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </details>

      {selectedEntity && (
        <section className="entity-results" aria-live="polite">
          <div className="entity-results-heading">
            <div>
              <h4>{selectedEntity.name}</h4>
              <p>{selectedEntity.type.replace(/([a-z])([A-Z])/g, "$1 $2")} · papers mentioning this entity</p>
            </div>
            <button type="button" className="icon-button" aria-label="Clear selected entity" onClick={onClearEntity}>
              <X size={15} aria-hidden="true" />
            </button>
          </div>
          {entityLoading ? (
            <p className="detail-loading"><LoaderCircle className="spin" size={15} /> Finding papers…</p>
          ) : entityError ? (
            <p className="detail-error" role="alert">{entityError}</p>
          ) : entityPapers?.length ? (
            <ul className="entity-paper-results">
              {entityPapers.map((paper) => (
                <li key={paper.id}>
                  <button type="button" onClick={() => onSelectPaper(paper.id)}>
                    <span>{paper.short}</span><span>{paper.year}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty-note">No papers mentioning this entity were returned.</p>
          )}
        </section>
      )}
    </div>
  );
}

function PaperLibrary({
  papers,
  loading,
  dataError,
  selectedPaperId,
  onSelectPaper,
  detailProps,
}: {
  papers: Paper[];
  loading: boolean;
  dataError: string | null;
  selectedPaperId: number | null;
  onSelectPaper: (paperId: number) => void;
  detailProps: Omit<Parameters<typeof PaperDetailPanel>[0], "paperId" | "onSelectPaper">;
}) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const groups = [...new Set(papers.map((paper) => paper.group))];
  const filtered = papers.filter((paper) => {
    const matchesGroup = group === "all" || paper.group === group;
    const searchText = `${paper.title} ${paper.short} ${paper.authors} ${paper.venue}`.toLowerCase();
    return matchesGroup && searchText.includes(query.toLowerCase());
  });

  return (
    <main className="library-view">
      <header className="library-heading">
        <div>
          <h1>The paper collection</h1>
          <p>Browse the 25-paper NER corpus and follow its in-collection references.</p>
        </div>
        <span className="collection-count">{papers.length || "—"} papers</span>
      </header>
      <div className="library-controls">
        <label className="search-field">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search papers</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Title, author, venue…" />
        </label>
        <label className="select-field">
          <span className="sr-only">Filter by research group</span>
          <select value={group} onChange={(event) => setGroup(event.target.value)}>
            <option value="all">All research groups</option>
            {groups.map((item) => <option value={item} key={item}>{item}</option>)}
          </select>
          <ChevronDown size={15} aria-hidden="true" />
        </label>
      </div>
      {dataError && <p className="inline-error" role="alert"><CircleAlert size={16} />{dataError}</p>}
      <div className="library-layout">
        <section className="library-results" aria-label="Paper results">
          <div className="library-results-heading">
            <span>{loading ? "Loading records…" : `${filtered.length} ${filtered.length === 1 ? "paper" : "papers"}`}</span>
            <span>Sorted by collection order</span>
          </div>
          <PaperButtons papers={filtered} selectedPaperId={selectedPaperId} onSelectPaper={onSelectPaper} />
          {!loading && filtered.length === 0 && !dataError && <p className="empty-note">No papers match this search.</p>}
        </section>
        <aside className="library-detail" aria-label="Selected paper details">
          <PaperDetailPanel {...detailProps} paperId={selectedPaperId} onSelectPaper={onSelectPaper} />
        </aside>
      </div>
    </main>
  );
}

function App() {
  const [view, setView] = useState<View>("workspace");
  const [papers, setPapers] = useState<Paper[]>([]);
  const [links, setLinks] = useState<CitationLink[]>([]);
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [demo, setDemo] = useState<DemoInfo | null>(null);
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);
  const [graphError, setGraphError] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [memory, setMemory] = useState<Record<string, unknown> | null>(null);
  const [question, setQuestion] = useState("");
  const [selectedDemo, setSelectedDemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [selectedPaperId, setSelectedPaperId] = useState<number | null>(null);
  const [paperDetail, setPaperDetail] = useState<PaperDetailResponse | null>(null);
  const [paperGraph, setPaperGraph] = useState<PaperGraphResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [paperGraphError, setPaperGraphError] = useState<string | null>(null);
  const [entityError, setEntityError] = useState<string | null>(null);
  const [entityLoading, setEntityLoading] = useState(false);
  const [selectedEntity, setSelectedEntity] = useState<EntitySelection | null>(null);
  const [entityPapers, setEntityPapers] = useState<EntityPaper[] | null>(null);
  const entityRequestRef = useRef<AbortController | null>(null);

  async function loadData(signal?: AbortSignal) {
    setDataLoading(true);
    setDataError(null);
    setGraphError(null);
    const [statusResult, demoResult, graphResult] = await Promise.allSettled([
      api.status(signal),
      api.demo(signal),
      api.graph(signal),
    ]);

    if (signal?.aborted) return;

    if (statusResult.status === "fulfilled") {
      setStatus(statusResult.value);
      setStatusError(null);
    } else {
      setStatusError(messageFromError(statusResult.reason));
    }

    if (demoResult.status === "fulfilled") {
      setDemo(demoResult.value);
      setDemoError(null);
      setSelectedDemo((current) => current || demoResult.value.questions[0] || "");
    } else {
      setDemoError(messageFromError(demoResult.reason));
    }

    if (graphResult.status === "fulfilled") {
      setPapers(graphResult.value.papers);
      setLinks(graphResult.value.links);
    } else {
      setGraphError(messageFromError(graphResult.reason));
      try {
        const records = await api.papers(signal);
        if (signal?.aborted) return;
        setPapers(records);
        setLinks([]);
      } catch (error) {
        if (signal?.aborted) return;
        setDataError(messageFromError(error));
      }
    }

    setDataLoading(false);
  }

  useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (selectedPaperId === null) {
      setPaperDetail(null);
      setPaperGraph(null);
      setDetailError(null);
      setPaperGraphError(null);
      setSelectedEntity(null);
      setEntityPapers(null);
      entityRequestRef.current?.abort();
      entityRequestRef.current = null;
      return;
    }

    const controller = new AbortController();
    setDetailLoading(true);
    setDetailError(null);
    setPaperGraphError(null);
    setPaperDetail(null);
    setPaperGraph(null);
    setSelectedEntity(null);
    setEntityPapers(null);
    entityRequestRef.current?.abort();
    entityRequestRef.current = null;

    Promise.allSettled([
      api.paper(selectedPaperId, controller.signal),
      api.paperGraph(selectedPaperId, controller.signal),
    ]).then(([detailResult, graphResult]) => {
      if (controller.signal.aborted) return;
      if (detailResult.status === "fulfilled") {
        setPaperDetail(detailResult.value);
      } else {
        setDetailError(messageFromError(detailResult.reason));
      }
      if (graphResult.status === "fulfilled") {
        setPaperGraph(graphResult.value);
      } else {
        setPaperGraphError(messageFromError(graphResult.reason));
        setPaperGraph(null);
      }
      setDetailLoading(false);
    });

    return () => controller.abort();
  }, [selectedPaperId]);

  async function selectEntity(entity: EntitySelection) {
    entityRequestRef.current?.abort();
    const controller = new AbortController();
    entityRequestRef.current = controller;
    setSelectedEntity(entity);
    setEntityPapers(null);
    setEntityError(null);
    setEntityLoading(true);
    try {
      const results = await api.entityPapers(entity.id, controller.signal);
      if (controller.signal.aborted) return;
      setEntityPapers(results);
    } catch (error) {
      if (!controller.signal.aborted) setEntityError(messageFromError(error));
    } finally {
      if (!controller.signal.aborted) setEntityLoading(false);
    }
  }

  function clearEntity() {
    entityRequestRef.current?.abort();
    entityRequestRef.current = null;
    setSelectedEntity(null);
    setEntityPapers(null);
    setEntityError(null);
    setEntityLoading(false);
  }

  async function askQuestion(rawQuestion: string, replay = false) {
    const trimmed = rawQuestion.trim();
    if (!trimmed || busy) return;

    const userId = crypto.randomUUID();
    const assistantId = crypto.randomUUID();
    setMessages((current) => [
      ...current,
      { id: userId, role: "user", text: trimmed },
      { id: assistantId, role: "assistant", text: "", status: "streaming", steps: [], resetCount: 0 },
    ]);
    setBusy(true);
    setRequestError(null);
    setQuestion("");

    const onEvent = (event: AskEvent) => {
      if (event.event === "answer") setMemory(event.memory);
      setMessages((current) => current.map((message) => {
        if (message.id !== assistantId || message.role !== "assistant") return message;
        switch (event.event) {
          case "step": {
            const step: AgentStep = {
              agent: event.agent,
              note: event.note,
              seconds: event.seconds,
              plan: event.plan,
              verification: event.verification,
            };
            return {
              ...message,
              steps: [...(message.steps ?? []), step],
              plan: event.plan ?? message.plan,
              verification: event.verification ?? message.verification,
            };
          }
          case "token":
            return { ...message, text: message.text + event.text };
          case "reset":
            return { ...message, text: "", resetCount: (message.resetCount ?? 0) + 1 };
          case "answer":
            return {
              ...message,
              text: event.answer,
              status: "complete",
              citations: event.citations,
              items: event.items,
              verification: event.verification,
              plan: event.plan,
              graphQuery: event.graph_query,
              trace: event.under_the_hood,
            };
          case "error":
            return { ...message, status: "error", error: event.message };
        }
      }));
    };

    try {
      await api.ask(trimmed, memory, replay, onEvent);
    } catch (error) {
      const message = messageFromError(error);
      setMessages((current) => current.map((item) =>
        item.id === assistantId ? { ...item, status: "error", error: message } : item,
      ));
      setRequestError(message);
    } finally {
      setBusy(false);
    }
  }

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void askQuestion(question);
  }

  function handleQuestionKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void askQuestion(question);
    }
  }

  function openCitation(citation: Citation) {
    if (citation.paper_id === null) return;        // a graph-query row has no single source paper to open
    setSelectedPaperId(citation.paper_id);
    setView("workspace");
  }

  const activePaperIds = useMemo(() => {
    const current = getLastAssistant(messages);
    const ids = [
      ...(current?.citations ?? []).map((citation) => citation.paper_id),
      ...(current?.items ?? []).map((item) => item.paper_id),
    ].filter((id): id is number => id !== null);
    return [...new Set(ids)];
  }, [messages]);
  const groupCounts = papers.reduce<Record<string, number>>((counts, paper) => {
    counts[paper.group] = (counts[paper.group] ?? 0) + 1;
    return counts;
  }, {});
  const detailProps = {
    detail: paperDetail,
    paperGraph,
    loading: detailLoading,
    detailError,
    graphError: paperGraph ? null : paperGraphError,
    selectedEntity,
    entityPapers,
    entityLoading,
    entityError,
    onSelectEntity: selectEntity,
    onClearEntity: clearEntity,
  };

  return (
    <div className="app-shell">
      <aside className="side-rail">
        <button className="brand-lockup" type="button" onClick={() => setView("workspace")}>
          <span className="brand-mark" aria-hidden="true"><Orbit size={20} /></span>
          <span className="brand-name">PAPER<span>AGENTS</span></span>
        </button>

        <div className="rail-section">
          <p className="rail-label">Research</p>
          <nav aria-label="Primary navigation">
            <button
              type="button"
              className={`rail-link ${view === "workspace" ? "is-current" : ""}`}
              aria-current={view === "workspace" ? "page" : undefined}
              onClick={() => setView("workspace")}
            >
              <Sparkles size={17} aria-hidden="true" />
              <span>Ask the collection</span>
              <ArrowRight size={14} className="rail-link-arrow" aria-hidden="true" />
            </button>
            <button
              type="button"
              className={`rail-link ${view === "library" ? "is-current" : ""}`}
              aria-current={view === "library" ? "page" : undefined}
              onClick={() => setView("library")}
            >
              <Library size={17} aria-hidden="true" />
              <span>Paper library</span>
              <span className="rail-count">{papers.length || "—"}</span>
            </button>
          </nav>
        </div>

        <div className="rail-collection">
          <div className="rail-collection-heading">
            <BookOpen size={15} aria-hidden="true" />
            <span>Collection</span>
          </div>
          <p>Named entity recognition</p>
          <span>{papers.length ? `${papers.length} papers · ${Object.keys(groupCounts).length} groups` : "Local corpus"}</span>
        </div>

        <div className="rail-spacer" />

        <div className="rail-status">
          <div className="rail-status-heading">
            <span>Local services</span>
            <button
              className="icon-button"
              type="button"
              onClick={() => void loadData()}
              aria-label="Refresh local service status and collection"
              title="Refresh local status"
            >
              <RefreshCw size={14} aria-hidden="true" />
            </button>
          </div>
          {statusError ? (
            <p className="service-error" role="status">Status check failed: {statusError}</p>
          ) : (
            <>
              <StatusIndicator name="Neo4j" connected={Boolean(status?.neo4j)} checking={!status && !statusError} />
              <StatusIndicator name="Ollama" connected={Boolean(status?.ollama)} checking={!status && !statusError} />
              {status?.error && <p className="service-error">{status.error}</p>}
              {status && <p className="service-models">{status.llm} · {status.embedder}</p>}
            </>
          )}
          {dataLoading && <p className="service-loading"><LoaderCircle className="spin" size={13} /> Syncing collection…</p>}
        </div>
        <p className="rail-footnote">MEF University · COMP 451</p>
      </aside>

      <div className="main-shell">
        <header className="top-bar">
          <div className="top-bar-context">
            <span className="top-bar-mark"><Waypoints size={15} aria-hidden="true" /></span>
            <span>NER research field</span>
            <span className="top-bar-divider" aria-hidden="true">/</span>
            <span className="top-bar-subtle">Local workspace</span>
          </div>
          <div className="top-bar-actions">
            {demoError && <span className="top-bar-warning" title={demoError}><CircleAlert size={14} /> Demo data unavailable</span>}
            <span className="local-badge"><span aria-hidden="true" /> Local data</span>
          </div>
        </header>

        {view === "workspace" ? (
          <main className="workspace-view">
            <section className="ask-column" aria-label="Ask the research collection">
              <div className="workspace-intro">
                <h1>Find the thread<br />between <em>papers.</em></h1>
                <p>Ask across the collection. Follow every answer back to its evidence.</p>
              </div>

              <form className="question-composer" onSubmit={submitQuestion}>
                <label htmlFor="research-question">Ask a research question</label>
                <textarea
                  id="research-question"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={handleQuestionKeyDown}
                  placeholder="What would you like to understand?"
                  rows={4}
                  disabled={busy}
                />
                <div className="composer-footer">
                  <span className="composer-hint"><Command size={13} aria-hidden="true" /> Ctrl / Cmd + Enter</span>
                  <button className="ask-button" type="submit" disabled={busy || !question.trim()}>
                    {busy ? <LoaderCircle className="spin" size={16} /> : <Send size={15} />}
                    <span>{busy ? "Researching" : "Ask the papers"}</span>
                  </button>
                </div>
              </form>

              <div className="demo-controls">
                <div className="demo-copy">
                  <span className="demo-icon"><Play size={12} fill="currentColor" aria-hidden="true" /></span>
                  <div>
                    <strong>Replay a recorded question</strong>
                    <span>{demo?.cached ? "Recorded answer · no model wait" : "Saved question · live answer"}</span>
                  </div>
                </div>
                <label className="demo-select">
                  <span className="sr-only">Choose a recorded research question</span>
                  <select
                    value={selectedDemo}
                    onChange={(event) => setSelectedDemo(event.target.value)}
                    disabled={!demo?.questions.length || busy}
                  >
                    {demo?.questions.map((item) => <option value={item} key={item}>{item}</option>)}
                    {!demo?.questions.length && <option value="">No saved questions</option>}
                  </select>
                  <ChevronDown size={15} aria-hidden="true" />
                </label>
                <button
                  type="button"
                  className="demo-play-button"
                  disabled={!selectedDemo || busy || !demo}
                  onClick={() => void askQuestion(selectedDemo, Boolean(demo?.cached))}
                  aria-label={demo?.cached ? "Replay this saved answer" : "Ask this saved question live"}
                >
                  {busy ? <LoaderCircle className="spin" size={15} /> : <ArrowRight size={15} />}
                </button>
              </div>

              {requestError && (
                <div className="request-error" role="alert">
                  <CircleAlert size={16} aria-hidden="true" />
                  <p>{requestError}</p>
                  <button type="button" onClick={() => setRequestError(null)} aria-label="Dismiss error"><X size={14} /></button>
                </div>
              )}

              {dataError && (
                <div className="request-error" role="alert">
                  <Database size={16} aria-hidden="true" />
                  <p>Paper metadata could not be loaded: {dataError}</p>
                  <button type="button" onClick={() => void loadData()} aria-label="Retry loading collection"><RefreshCw size={14} /></button>
                </div>
              )}

              <div className="conversation" aria-live="off">
                {messages.length === 0 ? (
                  <div className="conversation-empty">
                    <span className="empty-rule" aria-hidden="true" />
                    <p>Begin with a question, or replay a saved exploration.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuestion("How do BERT and LUKE differ in how they represent entities?");
                        document.getElementById("research-question")?.focus();
                      }}
                    >
                      Try a comparison <ArrowUpRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  messages.map((message) => (
                    <div className={`message message-${message.role}`} key={message.id}>
                      {message.role === "user" ? (
                        <p className="user-question">{message.text}</p>
                      ) : (
                        <AssistantResponse
                          message={message}
                          onOpenCitation={openCitation}
                          onSelectPaper={(paperId) => setSelectedPaperId(paperId)}
                        />
                      )}
                    </div>
                  ))
                )}
              </div>

              {messages.length > 0 && (
                <div className="conversation-actions">
                  <span>{memory ? "Follow-up context is active" : "New research thread"}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setMemory(null);
                      setRequestError(null);
                    }}
                  >
                    Clear thread
                  </button>
                </div>
              )}
            </section>

            <aside className="constellation-panel" aria-label="Paper citation constellation">
              <div className="constellation-heading">
                <div>
                  <h2>Cited constellation</h2>
                  <p>{papers.length ? `${papers.length} papers connected by in-collection citations` : "The local paper graph"}</p>
                </div>
                <div className="graph-heading-actions">
                  <span className="graph-count">{graphError ? "Unavailable" : `${links.length} links`}</span>
                  <button type="button" className="icon-button" onClick={() => void loadData()} aria-label="Refresh paper graph">
                    <RefreshCw size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {graphError && (
                <div className="graph-warning" role="status">
                  <CircleAlert size={15} aria-hidden="true" />
                  <span>Live citation links unavailable. The paper index remains available.</span>
                </div>
              )}

              <div className="constellation-stage">
                {dataLoading && papers.length === 0 ? (
                  <div className="graph-state"><LoaderCircle className="spin" size={18} /><span>Loading collection…</span></div>
                ) : papers.length === 0 ? (
                  <div className="graph-state graph-state-error">
                    <Database size={19} />
                    <strong>No paper graph to display</strong>
                    <span>Start the local API, Neo4j, and Ollama, then refresh.</span>
                  </div>
                ) : (
                  <>
                    <div className="graph-axis-label graph-axis-top">{Math.max(...papers.map((paper) => paper.year))}</div>
                    <div className="graph-axis-label graph-axis-bottom">{Math.min(...papers.map((paper) => paper.year))}</div>
                    <Suspense fallback={<div className="graph-state" role="status">Loading 3D constellation…</div>}>
                      <ConstellationGraph
                        papers={papers}
                        links={links}
                        selectedPaperId={selectedPaperId}
                        activePaperIds={activePaperIds}
                        onSelectPaper={setSelectedPaperId}
                      />
                    </Suspense>
                    <div className="graph-instructions">
                      <span>Drag to rotate</span><span aria-hidden="true">·</span><span>Scroll to zoom</span>
                    </div>
                  </>
                )}
              </div>

              <div className="graph-legend">
                {Object.entries(groupCounts).map(([group, count]) => (
                  <span className={`legend-item ${groupClass(group)}`} key={group}>
                    <span className="legend-dot" aria-hidden="true" />
                    <span>{groupLabel(group)}</span>
                    <span className="legend-count">{count}</span>
                  </span>
                ))}
              </div>

              <p className="graph-caption">
                Position encodes research group and publication year. Lines show only citations recorded in this collection. Use the paper index for keyboard navigation.
              </p>

              <details className="paper-index-disclosure">
                <summary>
                  <span>Browse all papers</span>
                  <span className="disclosure-count">{papers.length}</span>
                  <ChevronDown size={15} aria-hidden="true" />
                </summary>
                <PaperButtons
                  papers={papers}
                  selectedPaperId={selectedPaperId}
                  onSelectPaper={setSelectedPaperId}
                  compact
                />
              </details>

              <div className="selected-paper-panel">
                <PaperDetailPanel
                  {...detailProps}
                  paperId={selectedPaperId}
                  onSelectPaper={setSelectedPaperId}
                />
              </div>
            </aside>
          </main>
        ) : (
          <PaperLibrary
            papers={papers}
            loading={dataLoading}
            dataError={dataError}
            selectedPaperId={selectedPaperId}
            onSelectPaper={setSelectedPaperId}
            detailProps={detailProps}
          />
        )}
      </div>
    </div>
  );
}

export { App };
