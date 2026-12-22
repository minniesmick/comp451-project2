import { useEffect, useState } from "react";
import { api } from "../api";
import type { CitationLink, DemoInfo, Insights, Paper, ServiceStatus } from "../types";

export interface Collection {
  papers: Paper[];
  links: CitationLink[];
  byId: Map<number, Paper>;
  cites: Map<number, number[]>;
  citedBy: Map<number, number[]>;
  status: ServiceStatus | null;
  insights: Insights | null;
  demo: DemoInfo | null;
  error: string;
  reload: () => void;
}

export const GROUPS = [
  { name: "General NER and CoNLL-2003", short: "General NER", color: "var(--general)" },
  { name: "Nested NER", short: "Nested NER", color: "var(--nested)" },
  { name: "Biomedical NER", short: "Biomedical NER", color: "var(--bio)" },
];
export const groupOf = (paper?: Paper | { group: string }) => GROUPS.find((g) => g.name === paper?.group) ?? { name: "", short: "Graph", color: "var(--muted)" };

/** Everything that does not change between questions, loaded once. */
export function useCollection(): Collection {
  const [graph, setGraph] = useState<{ papers: Paper[]; links: CitationLink[] }>({ papers: [], links: [] });
  const [status, setStatus] = useState<ServiceStatus | null>(null);
  const [insights, setInsights] = useState<Insights | null>(null);
  const [demo, setDemo] = useState<DemoInfo | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const stop = new AbortController();
    const failed = (e: unknown) => { if (!stop.signal.aborted) setError(e instanceof Error ? e.message : String(e)); };
    setError("");
    api.status(stop.signal).then(setStatus).catch(failed);
    api.graph(stop.signal).then(setGraph).catch(failed);
    api.insights(stop.signal).then(setInsights).catch(failed);
    api.demo(stop.signal).then(setDemo).catch(failed);
    return () => stop.abort();
  }, [attempt]);

  const cites = new Map<number, number[]>(), citedBy = new Map<number, number[]>();
  for (const { s, t } of graph.links) {
    cites.set(s, [...(cites.get(s) ?? []), t]);
    citedBy.set(t, [...(citedBy.get(t) ?? []), s]);
  }
  return { ...graph, byId: new Map(graph.papers.map((p) => [p.id, p])), cites, citedBy, status, insights, demo, error, reload: () => setAttempt((n) => n + 1) };
}
