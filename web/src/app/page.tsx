"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Comms, type Message } from "@/components/Comms";
import { Constellation } from "@/components/Constellation";
import { Evidence } from "@/components/Evidence";
import { FlowStrip, type AgentView } from "@/components/FlowStrip";
import { TopBar } from "@/components/TopBar";
import { ask, getGraph, getStatus, type AgentName, type Citation, type GraphData, type Memory, type Status } from "@/lib/api";

const AGENT_ORDER: AgentName[] = ["planner", "retriever", "answerer", "verifier"];
const idle = (): Record<AgentName, AgentView> => ({
  planner: { state: "idle", note: "" }, retriever: { state: "idle", note: "" }, answerer: { state: "idle", note: "" }, verifier: { state: "idle", note: "" },
});
const PENDING: Record<AgentName, string> = { planner: "Retrieving passages and graph relations…", retriever: "Writing the answer…", answerer: "Checking every claim…", verifier: "Finishing…" };

export default function Page() {
  const [status, setStatus] = useState<Status | null>(null);
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [agents, setAgents] = useState(idle);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [activeCite, setActiveCite] = useState<string | null>(null);
  const [memory, setMemory] = useState<Memory>({});
  const [retrieved, setRetrieved] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const counter = useRef(0);

  useEffect(() => {
    const load = () => getStatus().then(setStatus).catch(() => setStatus({ neo4j: false, ollama: false, llm: "--", embedder: "--" }));
    load();
    getGraph().then(setGraph).catch(() => setGraph(null));
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!busy) return;
    const start = performance.now();
    const timer = setInterval(() => setElapsed((performance.now() - start) / 1000), 100);
    return () => clearInterval(timer);
  }, [busy]);

  const run = useCallback(async (question: string) => {
    if (busy) return;
    setBusy(true);
    setElapsed(0);
    setActiveCite(null);
    const userId = ++counter.current, botId = ++counter.current;
    setMessages((m) => [...m, { id: userId, role: "user", text: question }, { id: botId, role: "bot", text: "", pending: "Planning…" }]);
    setAgents({ ...idle(), planner: { state: "working", note: "" } });
    const patch = (fn: (m: Message) => Message) => setMessages((all) => all.map((m) => (m.id === botId ? fn(m) : m)));
    try {
      for await (const event of ask(question, memory)) {
        if (event.event === "step") {
          setAgents((prev) => {
            const next = { ...prev };
            const rounds = event.agent === "answerer" ? (prev.answerer.rounds ?? 0) + 1 : prev[event.agent].rounds;
            next[event.agent] = { state: "done", note: event.note, seconds: event.seconds, rounds };
            if (event.agent === "planner" && event.plan) for (const a of AGENT_ORDER.slice(1)) if (!event.plan.agents.includes(a)) next[a] = { state: "skipped", note: "" };
            const upcoming = AGENT_ORDER[AGENT_ORDER.indexOf(event.agent) + 1];
            if (upcoming && next[upcoming].state !== "skipped") next[upcoming] = { ...next[upcoming], state: "working" };
            if (event.agent === "verifier" && event.verification?.unsupported.length && (next.answerer.rounds ?? 0) < 2) next.answerer = { ...next.answerer, state: "working" };
            return next;
          });
          patch((m) => ({ ...m, pending: PENDING[event.agent] }));
        } else if (event.event === "answer") {
          setMemory(event.memory);
          setCitations(event.citations);
          const ids = new Set<number>();
          event.citations.forEach((c) => c.paper_id != null && ids.add(c.paper_id));
          event.items.forEach((i) => ids.add(i.paper_id));
          event.plan?.paper_ids.forEach((p) => ids.add(p));
          setRetrieved([...ids]);
          const next: string[] = [];
          if (event.plan?.intent === "explore" && event.memory.last_list?.length) next.push("Show me the details of the first paper");
          if (event.memory.focus) next.push("Which papers does this paper cite?", "Which papers in this collection cite this paper?");
          patch((m) => ({ ...m, pending: undefined, text: event.answer, citations: event.citations, verification: event.verification, next }));
        } else if (event.event === "error") {
          throw new Error(event.message);
        }
      }
    } catch (error) {
      patch((m) => ({ ...m, role: "error", pending: undefined, text: `Something went wrong: ${(error as Error).message}. Check that Neo4j and Ollama are running (python -m paperagents doctor).` }));
      setAgents(idle());
    } finally {
      setBusy(false);
    }
  }, [busy, memory]);

  return (
    <div className="relative z-10 grid h-dvh grid-rows-[auto_1fr]">
      <TopBar status={status} elapsed={elapsed} running={busy} />
      <main className="grid min-h-0 gap-4 p-4 lg:grid-cols-[minmax(380px,0.9fr)_minmax(0,1.4fr)_minmax(300px,0.7fr)]">
        <Comms messages={messages} busy={busy} activeCite={activeCite} onCite={(id) => setActiveCite((cur) => (cur === id ? null : id))} onAsk={run} />
        <div className="flex min-h-0 flex-col gap-4">
          <Constellation graph={graph} focus={memory.focus ?? null} retrieved={retrieved} working={busy} />
          <FlowStrip agents={agents} />
        </div>
        <Evidence citations={citations} active={activeCite} onSelect={setActiveCite} />
      </main>
    </div>
  );
}
