export interface Paper {
  id: number;
  title: string;
  short: string;
  authors: string;
  venue: string;
  year: number;
  group: string;
  url?: string;
}

export interface CitationLink {
  s: number;
  t: number;
}

export interface GraphResponse {
  papers: Paper[];
  links: CitationLink[];
}

export interface PaperReference {
  id: number;
  title: string;
  year: number;
  venue?: string;
}

export interface EntityPaper {
  id: number;
  short: string;
  title: string;
  year: number;
  group: string;
}

export interface PaperDetailResponse {
  paper: Paper;
  cites: PaperReference[];
  cited_by: PaperReference[];
}

export interface PaperGraphResponse {
  paper: Paper;
  nodes: Array<{
    id: string;
    type: string;
    name: string;
    value?: string;
    mentions: number;
  }>;
  links: Array<{ s: string; t: string; type: string }>;
}

export interface ServiceStatus {
  neo4j: boolean;
  ollama: boolean;
  llm: string;
  embedder: string;
  papers?: number;
  chunks?: number;
  citations?: number;
  error?: string;
}

export interface DemoInfo {
  questions: string[];
  cached: boolean;
}

export interface Citation {
  id: string;
  /** Evidence taken from a knowledge-graph query or relation has no single source paper: these three are then null. */
  paper_id: number | null;
  paper: string | null;
  year: number | null;
  passage: string;
  kind: string;
}

export interface SearchItem {
  paper_id: number;
  title: string;
  year: number;
  venue?: string;
}

export interface ResearchPlan {
  intent: string;
  paper_ids: number[];
  topic: string;
  subtasks: string[];
  agents: string[];
}

export interface Verification {
  checked: number;
  supported: number;
  unsupported: string[];
  removed?: number;
}

export interface GraphQuery {
  cypher: string;
  rows: Record<string, unknown>[];
  error?: string;
}

export interface AgentStep {
  agent: string;
  note: string;
  seconds: number;
  plan?: ResearchPlan;
  verification?: Verification;
}

export interface TraceCall {
  kind: string;
  [key: string]: unknown;
}

export interface AnswerPayload {
  answer: string;
  citations: Citation[];
  items: SearchItem[];
  memory: Record<string, unknown>;
  verification?: Verification;
  plan?: ResearchPlan;
  table?: ComparisonTable;
  under_the_hood?: {
    steps: AgentStep[];
    calls: TraceCall[];
  };
}

export type AskEvent =
  | { event: "step"; agent: AgentStep["agent"]; note: string; seconds: number; plan?: ResearchPlan; verification?: Verification }
  | { event: "token"; text: string }
  | { event: "reset" }
  | { event: "answer"; answer: AnswerPayload["answer"]; citations: Citation[]; items: SearchItem[]; memory: Record<string, unknown>; verification?: Verification; plan?: ResearchPlan; graph_query?: GraphQuery; table?: ComparisonTable; under_the_hood?: AnswerPayload["under_the_hood"] }
  | { event: "error"; message: string };

export type RequestMemory = Record<string, unknown> | null;

export interface ComparisonTable {
  columns: Array<{ paper_id: number; title: string; short: string; year: number; group: string }>;
  rows: Array<{ label: string; cells: string[][] }>;
}

export interface Insights {
  datasets: Array<{ name: string; papers: number }>;
  entity_types: Array<{ type: string; count: number }>;
  evaluation: { questions: number; citation_questions: number; retrieved: number; verified: number; precision: number; recall: number; median_seconds: number } | null;
  runs: Array<{ question: string; steps: Array<{ agent: string; seconds: number }> }>;
}
