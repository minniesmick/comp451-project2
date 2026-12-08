export type Group = "General NER and CoNLL-2003" | "Nested NER" | "Biomedical NER";

export interface Status {
  neo4j: boolean;
  ollama: boolean;
  llm: string;
  embedder: string;
  papers?: number;
  chunks?: number;
  citations?: number;
}

export interface GraphPaper { id: number; short: string; title: string; year: number; venue: string; group: Group }
export interface GraphData { papers: GraphPaper[]; links: { s: number; t: number }[] }

export interface Citation { id: string; paper_id: number | null; paper: string | null; year: number | null; passage: string; kind: string }
export interface Memory { last_list?: number[]; focus?: number | null }
export interface Plan { intent: string; paper_ids: number[]; topic: string; subtasks: string[]; agents: string[] }
export interface Verification { checked: number; supported: number; unsupported: string[]; removed?: number }

export type AgentName = "planner" | "retriever" | "answerer" | "verifier";

export interface Table { columns: { paper_id: number; title: string; short: string; year: number; group: Group }[]; rows: { label: string; cells: string[][] }[] }
export type Call =
  | { kind: "cypher"; query: string; rows: number; ms: number }
  | { kind: "llm"; model: string; json: boolean; tokens?: number; ms: number; streamed?: boolean }
  | { kind: "search"; query: string; scoped_to: number[] | null; hits: { paper_id: number; score: number; rrf: number; in_vector: boolean; in_text: boolean }[] };
export interface UnderTheHood { steps: { agent: AgentName; note: string; seconds: number }[]; calls: Call[] }

export type EntityType = "ModelArchitecture" | "ResearchMethod" | "Dataset" | "ResearchTask" | "EvaluationMetric" | "ExperimentalResult" | "ResearchLimitation";
export interface SubNode { id: string; type: EntityType; name: string; value: string | null; mentions: number }
export interface SubGraph { paper: GraphPaper & { url?: string }; nodes: SubNode[]; links: { s: string; t: string; type: string }[] }
export interface EntityPaper { id: number; short: string; title: string; year: number; group: Group }

export type StreamEvent =
  | { event: "step"; agent: AgentName; note: string; seconds: number; plan?: Plan; verification?: Verification }
  | { event: "token"; text: string }
  | { event: "reset" }
  | { event: "answer"; answer: string; citations: Citation[]; items: { paper_id: number; title: string }[]; memory: Memory; verification?: Verification; plan?: Plan; table?: Table | null; under_the_hood?: UnderTheHood }
  | { event: "error"; message: string };

export async function getStatus(): Promise<Status> {
  return (await fetch("/api/status")).json();
}

export async function getGraph(): Promise<GraphData> {
  return (await fetch("/api/graph")).json();
}

/** Reads the newline-delimited JSON stream of the agents' steps. */
export async function getPaperGraph(id: number): Promise<SubGraph> {
  return (await fetch(`/api/paper/${id}/graph`)).json();
}

export async function getEntityPapers(entityId: string): Promise<EntityPaper[]> {
  return (await fetch(`/api/entity/papers?id=${encodeURIComponent(entityId)}`)).json();
}

export async function getDemo(): Promise<{ questions: string[]; cached: boolean }> {
  return (await fetch("/api/demo")).json();
}

export async function* ask(question: string, memory: Memory, options: { replay?: boolean; signal?: AbortSignal } = {}): AsyncGenerator<StreamEvent> {
  const response = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, memory, replay: !!options.replay }),
    signal: options.signal,
  });
  if (!response.ok || !response.body) throw new Error(`Server answered ${response.status}`);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let cut: number;
    while ((cut = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, cut).trim();
      buffer = buffer.slice(cut + 1);
      if (line) yield JSON.parse(line) as StreamEvent;
    }
  }
}
