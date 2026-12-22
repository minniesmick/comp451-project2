import type {
  AskEvent,
  ComparisonTable,
  Insights,
  DemoInfo,
  EntityPaper,
  GraphResponse,
  PaperDetailResponse,
  PaperGraphResponse,
  Paper,
  RequestMemory,
  ServiceStatus,
  TraceCall,
} from "./types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string") {
    throw new Error(`The answer stream returned an invalid "${key}" field.`);
  }
  return value;
}

function requiredNumber(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`The answer stream returned an invalid "${key}" field.`);
  }
  return value;
}

function parsePlan(value: unknown): Extract<AskEvent, { event: "answer" }>["plan"] {
  if (value === undefined || value === null) return undefined;
  if (
    !isRecord(value) ||
    typeof value.intent !== "string" ||
    !Array.isArray(value.paper_ids) ||
    !value.paper_ids.every((id) => typeof id === "number") ||
    typeof value.topic !== "string" ||
    !Array.isArray(value.subtasks) ||
    !value.subtasks.every((task) => typeof task === "string") ||
    !Array.isArray(value.agents) ||
    !value.agents.every((agent) => typeof agent === "string")
  ) {
    throw new Error("The answer stream returned an invalid research plan.");
  }
  return {
    intent: value.intent,
    paper_ids: value.paper_ids.map((id) => {
      if (typeof id !== "number") throw new Error("The answer stream returned an invalid research plan.");
      return id;
    }),
    topic: value.topic,
    subtasks: value.subtasks.map((task) => {
      if (typeof task !== "string") throw new Error("The answer stream returned an invalid research plan.");
      return task;
    }),
    agents: value.agents.map((agent) => {
      if (typeof agent !== "string") throw new Error("The answer stream returned an invalid research plan.");
      return agent;
    }),
  };
}

function parseVerification(value: unknown): Extract<AskEvent, { event: "answer" }>["verification"] {
  if (value === undefined || value === null) return undefined;
  if (
    !isRecord(value) ||
    typeof value.checked !== "number" ||
    typeof value.supported !== "number" ||
    !Array.isArray(value.unsupported) ||
    !value.unsupported.every((claim) => typeof claim === "string") ||
    (value.removed !== undefined && typeof value.removed !== "number")
  ) {
    throw new Error("The answer stream returned invalid verification results.");
  }
  return {
    checked: value.checked,
    supported: value.supported,
    unsupported: value.unsupported.map((claim) => {
      if (typeof claim !== "string") throw new Error("The answer stream returned invalid verification results.");
      return claim;
    }),
    ...(typeof value.removed === "number" ? { removed: value.removed } : {}),
  };
}

function parseCitation(value: unknown): Extract<AskEvent, { event: "answer" }>["citations"][number] {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !(value.paper_id === null || typeof value.paper_id === "number") ||
    !(value.paper === null || typeof value.paper === "string") ||
    !(value.year === null || typeof value.year === "number") ||
    typeof value.passage !== "string" ||
    typeof value.kind !== "string"
  ) {
    throw new Error("The answer stream returned malformed citation evidence.");
  }
  return {
    id: value.id,
    paper_id: value.paper_id,
    paper: value.paper,
    year: value.year,
    passage: value.passage,
    kind: value.kind,
  };
}

function parseSearchItem(value: unknown): Extract<AskEvent, { event: "answer" }>["items"][number] {
  if (
    !isRecord(value) ||
    typeof value.paper_id !== "number" ||
    typeof value.title !== "string" ||
    typeof value.year !== "number" ||
    (value.venue !== undefined && typeof value.venue !== "string")
  ) {
    throw new Error("The answer stream returned malformed paper results.");
  }
  return {
    paper_id: value.paper_id,
    title: value.title,
    year: value.year,
    ...(typeof value.venue === "string" ? { venue: value.venue } : {}),
  };
}

function parseStep(value: unknown): Extract<AskEvent, { event: "step" }> {
  if (!isRecord(value)) {
    throw new Error("The answer stream returned an invalid agent step.");
  }
  return {
    event: "step",
    agent: requiredString(value, "agent"),
    note: requiredString(value, "note"),
    seconds: requiredNumber(value, "seconds"),
    plan: parsePlan(value.plan),
    verification: parseVerification(value.verification),
  };
}

function parseTraceCall(value: unknown): TraceCall {
  if (!isRecord(value) || typeof value.kind !== "string") {
    throw new Error("The answer stream returned an invalid trace call.");
  }
  return value as TraceCall;
}

function parseGraphQuery(value: unknown): Extract<AskEvent, { event: "answer" }>["graph_query"] {
  if (!isRecord(value) || typeof value.cypher !== "string") return undefined;
  return {
    cypher: value.cypher,
    rows: Array.isArray(value.rows) ? value.rows.filter(isRecord) : [],
    error: typeof value.error === "string" && value.error ? value.error : undefined,
  };
}

function parseUnderTheHood(value: unknown): Extract<AskEvent, { event: "answer" }>["under_the_hood"] {
  if (value === undefined || value === null) return undefined;
  if (!isRecord(value) || !Array.isArray(value.steps) || !Array.isArray(value.calls)) {
    throw new Error("The answer stream returned an invalid research trace.");
  }
  return {
    steps: value.steps.map((step) => {
      const parsed = parseStep(step);
      return {
        agent: parsed.agent,
        note: parsed.note,
        seconds: parsed.seconds,
        plan: parsed.plan,
        verification: parsed.verification,
      };
    }),
    calls: value.calls.map(parseTraceCall),
  };
}

function parseEvent(line: string): AskEvent {
  let value: unknown;
  try {
    value = JSON.parse(line) as unknown;
  } catch (error) {
    throw new Error("The answer stream contained invalid JSON.", { cause: error });
  }

  if (!isRecord(value) || typeof value.event !== "string") {
    throw new Error("The answer stream returned an event without a valid type.");
  }

  switch (value.event) {
    case "token":
      return { event: "token", text: requiredString(value, "text") };
    case "reset":
      return { event: "reset" };
    case "error":
      return { event: "error", message: requiredString(value, "message") };
    case "step":
      return parseStep(value);
    case "answer": {
      if (!Array.isArray(value.citations) || !Array.isArray(value.items) || !isRecord(value.memory)) {
        throw new Error("The answer stream returned an incomplete answer payload.");
      }
      return {
        event: "answer",
        answer: requiredString(value, "answer"),
        citations: value.citations.map(parseCitation),
        items: value.items.map(parseSearchItem),
        memory: value.memory,
        plan: parsePlan(value.plan),
        verification: parseVerification(value.verification),
        graph_query: parseGraphQuery(value.graph_query),
        // built by our own server from the graph; only the two arrays are checked
        table: isRecord(value.table) && Array.isArray(value.table.columns) && Array.isArray(value.table.rows) ? (value.table as unknown as ComparisonTable) : undefined,
        under_the_hood: parseUnderTheHood(value.under_the_hood),
      };
    }
    default:
      throw new Error(`The answer stream returned an unknown event: ${value.event}.`);
  }
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText} while loading ${path}`);
  }
  return response.json() as Promise<T>;
}

export const api = {
  status: (signal?: AbortSignal) => getJson<ServiceStatus>("/api/status", signal),
  papers: (signal?: AbortSignal) => getJson<Paper[]>("/api/papers", signal),
  graph: (signal?: AbortSignal) => getJson<GraphResponse>("/api/graph", signal),
  paper: (id: number, signal?: AbortSignal) =>
    getJson<PaperDetailResponse>(`/api/paper/${id}`, signal),
  paperGraph: (id: number, signal?: AbortSignal) =>
    getJson<PaperGraphResponse>(`/api/paper/${id}/graph`, signal),
  entityPapers: (id: string, signal?: AbortSignal) =>
    getJson<EntityPaper[]>(`/api/entity/papers?${new URLSearchParams({ id })}`, signal),
  demo: (signal?: AbortSignal) => getJson<DemoInfo>("/api/demo", signal),
  insights: (signal?: AbortSignal) => getJson<Insights>("/api/insights", signal),
  async ask(
    question: string,
    memory: RequestMemory,
    replay: boolean,
    onEvent: (event: AskEvent) => void,
    signal?: AbortSignal,
  ): Promise<void> {
    const response = await fetch("/api/ask", {
      method: "POST",
      headers: {
        Accept: "application/x-ndjson",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ question, memory, replay }),
      signal,
    });

    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText} while asking the local research assistant.`);
    }
    if (!response.body) {
      throw new Error("The local API did not return a readable answer stream.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line) onEvent(parseEvent(line));
        newline = buffer.indexOf("\n");
      }
      if (done) break;
    }

    const finalLine = buffer.trim();
    if (finalLine) onEvent(parseEvent(finalLine));
  },
};
