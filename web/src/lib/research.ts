import { useCallback, useRef, useState } from "react";
import { api } from "../api";
import type { AgentStep, AnswerPayload, RequestMemory } from "../types";

export interface Turn {
  id: number;
  question: string;
  replay: boolean;
  steps: AgentStep[];
  text: string;
  result?: AnswerPayload;
  error?: string;
  stopped?: boolean;
}

/** The conversation: one turn per question, filled by the agent event stream. */
export function useResearch() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [busy, setBusy] = useState(false);
  const memory = useRef<RequestMemory>(null);
  const abort = useRef<AbortController | null>(null);
  const next = useRef(1);

  const ask = useCallback(async (question: string, replay = false) => {
    if (!question.trim() || abort.current) return;
    const id = next.current++;
    const controller = (abort.current = new AbortController());
    const patch = (change: (turn: Turn) => Partial<Turn>) => setTurns((all) => all.map((t) => (t.id === id ? { ...t, ...change(t) } : t)));
    setTurns((all) => [...all, { id, question: question.trim(), replay, steps: [], text: "" }]);
    setBusy(true);
    try {
      await api.ask(question.trim(), memory.current, replay, (event) => {
        if (event.event === "step") patch((t) => ({ steps: [...t.steps, event] }));
        else if (event.event === "token") patch((t) => ({ text: t.text + event.text }));
        else if (event.event === "reset") patch(() => ({ text: "" }));
        else if (event.event === "error") patch(() => ({ error: event.message }));
        else {
          memory.current = event.memory;
          patch(() => ({ text: event.answer, result: event }));
        }
      }, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) patch(() => ({ stopped: true }));
      else patch(() => ({ error: error instanceof Error ? error.message : String(error) }));
    } finally {
      abort.current = null;
      setBusy(false);
    }
  }, []);

  const stop = useCallback(() => abort.current?.abort(), []);
  const clear = useCallback(() => { abort.current?.abort(); memory.current = null; setTurns([]); }, []);
  return { turns, busy, ask, stop, clear };
}

export type Research = ReturnType<typeof useResearch>;
