"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Comms, type Message } from "@/components/Comms";
import { Evidence } from "@/components/Evidence";
import { FlowStrip, type AgentView } from "@/components/FlowStrip";
import { ServerHall } from "@/components/ServerHall";
import { TopBar } from "@/components/TopBar";
import { ask, getDemo, getGraph, getStatus, type AgentName, type Citation, type GraphData, type Memory, type Status } from "@/lib/api";
import { ROOM } from "@/lib/rooms";

const AGENT_ORDER: AgentName[] = ["planner", "retriever", "answerer", "verifier"];
const asleep = (): Record<AgentName, AgentView> => ({
  planner: { state: "asleep", note: "" }, retriever: { state: "asleep", note: "" }, answerer: { state: "asleep", note: "" }, verifier: { state: "asleep", note: "" },
});
const idle = (): Record<AgentName, AgentView> => ({
  planner: { state: "idle", note: "" }, retriever: { state: "idle", note: "" }, answerer: { state: "idle", note: "" }, verifier: { state: "idle", note: "" },
});
const PENDING: Record<AgentName, string> = { planner: "retriever: querying index and graph…", retriever: "answerer: composing the answer…", answerer: "verifier: checking claims…", verifier: "finalising…" };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function Page() {
  const [status, setStatus] = useState<Status | null>(null);
  const [graph, setGraph] = useState<GraphData | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [agents, setAgents] = useState(asleep);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [activeCite, setActiveCite] = useState<string | null>(null);
  const [memory, setMemory] = useState<Memory>({});
  const [retrieved, setRetrieved] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [lastQuestion, setLastQuestion] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [demo, setDemo] = useState<{ questions: string[]; cached: boolean }>({ questions: [], cached: false });
  const [demoRunning, setDemoRunning] = useState(false);
  const [projector, setProjector] = useState(false);
  const counter = useRef(0);
  const busyRef = useRef(false);
  const memoryRef = useRef<Memory>({});
  const stopDemo = useRef(false);

  useEffect(() => {
    const load = () => getStatus().then(setStatus).catch(() => setStatus({ neo4j: false, ollama: false, llm: "--", embedder: "--" }));
    load();
    getGraph().then(setGraph).catch(() => setGraph(null));
    getDemo().then(setDemo).catch(() => undefined);
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, []);

  // the analysts wake up one after another when the page opens
  useEffect(() => {
    const timers = AGENT_ORDER.map((agent, i) => setTimeout(() => setAgents((prev) => (prev[agent].state === "asleep" ? { ...prev, [agent]: { state: "idle", note: "" } } : prev)), 900 + i * 520));
    return () => timers.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (!busy) return;
    const start = performance.now();
    const timer = setInterval(() => setElapsed((performance.now() - start) / 1000), 100);
    return () => clearInterval(timer);
  }, [busy]);

  // projector mode: bigger type, higher contrast, full screen. Key P toggles, Esc leaves.
  const toggleProjector = useCallback((on?: boolean) => {
    setProjector((current) => {
      const next = on ?? !current;
      document.documentElement.classList.toggle("projector", next);
      if (next) document.documentElement.requestFullscreen?.().catch(() => undefined);
      else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => undefined);
      return next;
    });
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.matches?.("textarea, input");
      if (e.key === "Escape") { stopDemo.current = true; if (document.documentElement.classList.contains("projector")) toggleProjector(false); }
      else if ((e.key === "p" || e.key === "P") && !typing && !e.ctrlKey && !e.metaKey) toggleProjector();
    };
    const onFullscreen = () => { if (!document.fullscreenElement && document.documentElement.classList.contains("projector")) toggleProjector(false); };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => { window.removeEventListener("keydown", onKey); document.removeEventListener("fullscreenchange", onFullscreen); };
  }, [toggleProjector]);

  const run = useCallback(async (question: string, options: { replay?: boolean; memory?: Memory } = {}): Promise<Memory | undefined> => {
    if (busyRef.current) return undefined;
    busyRef.current = true;
    setBusy(true);
    setElapsed(0);
    setActiveCite(null);
    setLastQuestion(question);
    setSelected(null);
    const userId = ++counter.current, botId = ++counter.current;
    setMessages((m) => [...m, { id: userId, role: "user", text: question }, { id: botId, role: "bot", text: "", pending: "planner: reading the question…" }]);
    setAgents({ ...idle(), planner: { state: "working", note: "" } });
    const patch = (fn: (m: Message) => Message) => setMessages((all) => all.map((m) => (m.id === botId ? fn(m) : m)));
    let result: Memory | undefined;
    const attempt = async (replay: boolean) => {
      let live = "";
      for await (const event of ask(question, options.memory ?? memoryRef.current, { replay })) {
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
        } else if (event.event === "reset") {
          live = "";
          patch((m) => ({ ...m, live: undefined }));
        } else if (event.event === "token") {
          live += event.text;
          const snapshot = live;
          patch((m) => ({ ...m, live: snapshot }));
        } else if (event.event === "answer") {
          memoryRef.current = event.memory;
          result = event.memory;
          setMemory(event.memory);
          setCitations(event.citations);
          const ids = new Set<number>();
          event.citations.forEach((c) => c.paper_id != null && ids.add(c.paper_id));
          event.items.forEach((i) => ids.add(i.paper_id));
          event.plan?.paper_ids.forEach((p) => ids.add(p));
          event.table?.columns.forEach((c) => ids.add(c.paper_id));
          setRetrieved([...ids]);
          const next: string[] = [];
          if (event.plan?.intent === "explore" && event.memory.last_list?.length) next.push("Show me the details of the first paper");
          if (event.memory.focus) next.push("Which papers does this paper cite?", "Which papers in this collection cite this paper?");
          const streamed = live.length > 0;
          patch((m) => ({ ...m, pending: undefined, live: undefined, text: event.answer, citations: event.citations, verification: event.verification, next, table: event.table, hood: event.under_the_hood, plan: event.plan, fresh: !streamed }));
        } else if (event.event === "error") {
          throw new Error(event.message);
        }
      }
    };
    try {
      try {
        await attempt(!!options.replay);
      } catch (error) {
        // a live answer failed (model busy or offline): a stored demo answer keeps the demo going
        if (options.replay || !demo.cached || !demo.questions.includes(question)) throw error;
        patch((m) => ({ ...m, pending: "models unavailable, playing the stored answer…", live: undefined }));
        setAgents({ ...idle(), planner: { state: "working", note: "" } });
        await attempt(true);
      }
    } catch (error) {
      patch((m) => ({ ...m, role: "error", pending: undefined, live: undefined, text: `Something went wrong: ${(error as Error).message}. Check that Neo4j and Ollama are running (python -m paperagents doctor).` }));
      setAgents(idle());
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
    return result;
  }, [demo]);

  const runDemo = useCallback(async () => {
    if (busyRef.current || !demo.cached) return;
    setDemoRunning(true);
    stopDemo.current = false;
    memoryRef.current = {};
    setMemory({});
    let carried: Memory = {};
    for (const question of demo.questions) {
      if (stopDemo.current) break;
      const next = await run(question, { replay: true, memory: carried });
      if (!next) break;
      carried = next;
      await sleep(2200);
    }
    setDemoRunning(false);
  }, [demo, run]);

  const workingAgent = AGENT_ORDER.find((a) => agents[a].state === "working") ?? null;
  const groupColor = (paperId: number | null | undefined) => {
    const paper = graph?.papers.find((p) => p.id === paperId);
    return paper ? ROOM[paper.group].color : "var(--color-ink-3)";
  };
  const citeColor = (list: Citation[] | undefined, tag: string) => groupColor(list?.find((c) => c.id === tag)?.paper_id);

  return (
    <div className="projector-root relative z-10 grid grid-rows-[auto_1fr]">
      <TopBar status={status} elapsed={elapsed} running={busy} projector={projector} onProjector={() => toggleProjector()} />
      <main className="grid min-h-0 gap-4 p-4 lg:grid-cols-[minmax(390px,0.95fr)_minmax(0,1.5fr)_minmax(320px,0.75fr)]">
        <Comms messages={messages} busy={busy || demoRunning} working={workingAgent} activeCite={activeCite} onCite={(id) => setActiveCite((cur) => (cur === id ? null : id))}
          onAsk={(q) => run(q)} citeColor={citeColor} demo={{ cached: demo.cached, running: demoRunning }} onDemo={runDemo} />
        <div className="flex min-h-0 flex-col gap-4">
          <ServerHall graph={graph} focus={memory.focus ?? null} retrieved={retrieved} working={busy} selected={selected} onSelect={setSelected} onAsk={(q) => run(q)} />
          <FlowStrip agents={agents} />
        </div>
        <Evidence citations={citations} active={activeCite} onSelect={setActiveCite} graph={graph} question={lastQuestion} />
      </main>
    </div>
  );
}
