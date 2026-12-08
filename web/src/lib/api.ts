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

export type StreamEvent =
  | { event: "step"; agent: AgentName; note: string; seconds: number; plan?: Plan; verification?: Verification }
  | { event: "answer"; answer: string; citations: Citation[]; items: { paper_id: number; title: string }[]; memory: Memory; verification?: Verification; plan?: Plan }
  | { event: "error"; message: string };

export async function getStatus(): Promise<Status> {
  return (await fetch("/api/status")).json();
}

export async function getGraph(): Promise<GraphData> {
  return (await fetch("/api/graph")).json();
}

/** Reads the newline-delimited JSON stream of the agents' steps. */
export async function* ask(question: string, memory: Memory, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
  const response = await fetch("/api/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question, memory }),
    signal,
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
