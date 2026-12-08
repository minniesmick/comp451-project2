"use client";

import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mascot, MASCOT, type MascotKind } from "@/components/Mascot";
import SendHorizontalIcon from "@/icons/send-horizontal-icon";
import type { AnimatedIconHandle } from "@/icons/types";
import { ComparisonTable, UnderTheHoodPanel } from "@/components/Insight";
import type { AgentName, Citation, Plan, Table, UnderTheHood, Verification } from "@/lib/api";
import { Markdown } from "@/lib/markdown";

export interface Message {
  id: number;
  role: "user" | "bot" | "error";
  text: string;
  citations?: Citation[];
  verification?: Verification;
  next?: string[];
  pending?: string;
  fresh?: boolean;          // true until the answer has been typed out
  live?: string;            // the answer as the model writes it, before the verified version arrives
  table?: Table | null;
  hood?: UnderTheHood;
  plan?: Plan;
}

const AGENT_KIND: Record<AgentName, MascotKind> = { planner: "pip", retriever: "scout", answerer: "quill", verifier: "stamp" };
const CREW: MascotKind[] = ["pip", "scout", "quill", "stamp"];

const STARTERS = [
  { q: "I want to explore research papers about named entity recognition", hint: "explore" },
  { q: "How do BERT and LUKE differ in how they represent entities?", hint: "compare" },
  { q: "Which datasets are used to evaluate nested NER, and with what results?", hint: "datasets" },
  { q: "What limitations do the authors report for biomedical NER models?", hint: "limitations" },
];

/** Types an answer out the way a fast typist would: quick bursts, short pauses at punctuation. Click the text to skip. */
function useTyping(text: string, enabled: boolean, onProgress: () => void) {
  const [count, setCount] = useState(enabled ? 0 : text.length);
  const skip = useRef(false);
  useEffect(() => {
    if (!enabled || matchMedia("(prefers-reduced-motion: reduce)").matches) { setCount(text.length); return; }
    let raf = 0, last = performance.now(), shown = 0, pause = 0;
    const rate = Math.max(120, Math.min(260, text.length / 3.2)) / 1000; // characters per millisecond: long answers type faster
    const step = (now: number) => {
      const dt = Math.min(now - last, 80);
      last = now;
      if (skip.current || document.hidden) shown = text.length;
      else if (pause > 0) pause -= dt;
      else {
        shown = Math.min(text.length, shown + dt * rate * (0.6 + Math.random() * 0.9));
        const ch = text[Math.floor(shown) - 1];
        if (ch === "\n") pause = 140;
        else if (ch && ".!?".includes(ch)) pause = 90;
        else if (ch === ",") pause = 35;
      }
      setCount(Math.floor(shown));
      onProgress();
      if (shown < text.length) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, enabled]); // eslint-disable-line react-hooks/exhaustive-deps
  return { count, done: count >= text.length, skip: () => { skip.current = true; } };
}

/** The visible part of a half-typed markdown text: open bold is closed, a half-typed [E3] tag is held back. */
function partial(text: string, count: number, whole = false): string {
  let p = whole ? text : text.slice(0, count);
  if (whole || count < text.length) {
    p = p.replace(/\[E?\d*$/, "");
    if ((p.match(/\*\*/g) || []).length % 2 === 1) p += "**";
  }
  return p;
}

function Reply({ m, onCite, activeCite, citeColor, onAsk, busy, onProgress }: {
  m: Message; onCite: (id: string) => void; activeCite: string | null; busy: boolean; onProgress: () => void;
  citeColor: (citations: Citation[] | undefined, tag: string) => string; onAsk: (q: string) => void;
}) {
  const typing = useTyping(m.text, !!m.fresh, onProgress);
  return (
    <div className="min-w-0 max-w-[64ch] rounded-lg border border-line bg-floor-2 px-4 py-3 text-[14px] leading-[1.65]"
      onClick={typing.done ? undefined : typing.skip} title={typing.done ? undefined : "Click to show the whole answer"}>
      {m.table && <ComparisonTable table={m.table} />}
      <Markdown text={partial(m.text, typing.count)} onCite={onCite} activeCite={activeCite} chipColor={(tag) => citeColor(m.citations, tag)} />
      {!typing.done && <span aria-hidden className="ml-0.5 inline-block h-[1.05em] w-[7px] translate-y-[3px] bg-gold" style={{ animation: "blink-led .8s steps(2) infinite" }} />}
      <AnimatePresence>
        {typing.done && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}>
            {m.verification && (
              <p className="mono mt-3 flex items-center gap-1.5 border-t border-line pt-2.5 text-[11.5px]" style={{ color: m.verification.unsupported.length ? "var(--color-warn)" : "var(--color-ok)" }}>
                <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
                verified {m.verification.supported}/{m.verification.checked} claims against evidence{m.verification.removed ? ` · ${m.verification.removed} removed` : ""}
              </p>
            )}
            {m.hood && <UnderTheHoodPanel hood={m.hood} plan={m.plan} />}
            {m.next && m.next.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {m.next.map((q) => (
                  <button key={q} type="button" onClick={() => onAsk(q)} disabled={busy}
                    className="rounded-md border border-line-2 px-3 py-1.5 text-[12.5px] text-ink-2 transition-[border-color,color,transform] duration-150 hover:border-gold hover:text-ink active:scale-[0.97]">{q}</button>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Comms({ messages, busy, working, activeCite, onCite, onAsk, citeColor, demo, onDemo }: {
  messages: Message[]; busy: boolean; working: AgentName | null; activeCite: string | null; demo: { cached: boolean; running: boolean }; onDemo: () => void;
  onCite: (id: string) => void; onAsk: (q: string) => void; citeColor: (citations: Citation[] | undefined, tag: string) => string;
}) {
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const sendIcon = useRef<AnimatedIconHandle>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages]);
  useEffect(() => { if (!busy) area.current?.focus(); }, [busy]);
  const follow = useCallback(() => { end.current?.scrollIntoView({ block: "end" }); }, []);

  const submit = () => {
    const q = text.trim();
    if (!q || busy) return;
    setText("");
    if (area.current) area.current.style.height = "";
    onAsk(q);
  };
  const workerKind = AGENT_KIND[working ?? "planner"];

  return (
    <section className="room flex min-h-0 flex-col overflow-hidden" aria-label="Conversation">
      <div className="flex items-baseline justify-between gap-3 px-5 pt-4">
        <h2 className="display text-[15px]">Console</h2>
        <span className="label">{busy ? "analysts at work" : "ready"}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" role="log" aria-live="polite">
        {messages.length === 0 ? (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}>
            <h3 className="display text-[24px] leading-[1.15] text-balance">Research questions, answered from the graph.</h3>
            <p className="mt-2 max-w-[46ch] text-[13.5px] text-ink-2">25 papers on named entity recognition, a Neo4j knowledge graph, and four analysts. Every claim in an answer links to the passage it came from.</p>
            <ul className="mt-5 grid grid-cols-4 gap-2" aria-label="The analysts">
              {CREW.map((k, i) => {
                const { color, name, job } = MASCOT[k];
                return (
                  <motion.li key={k} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                    className="overflow-hidden rounded-lg border border-line text-center" style={{ background: `radial-gradient(ellipse at 50% 100%, color-mix(in oklch, ${color} 20%, transparent), transparent 75%), var(--color-well)` }}>
                    <div className="flex h-[100px] items-center justify-center"><Mascot kind={k} mood="idle" size={86} /></div>
                    <p className="mono border-t border-line px-1 py-1.5 text-[10.5px] uppercase tracking-wider" style={{ color }}>{name}<span className="block normal-case tracking-normal text-ink-3">{job}</span></p>
                  </motion.li>
                );
              })}
            </ul>
            <div className="mt-6 flex items-center justify-between gap-3">
              <p className="label">Try a question</p>
              <button type="button" onClick={onDemo} disabled={busy || !demo.cached} title={demo.cached ? "Plays the six demo questions one after another from stored answers" : "No stored demo yet: run python -m paperagents demo-record"}
                className="mono rounded-md border border-gold px-2.5 py-1 text-[11.5px] text-gold transition-[background-color,transform] hover:bg-gold/10 active:scale-[0.97] disabled:opacity-30">▶ run demo</button>
            </div>
            <ul className="mt-2 grid gap-1.5">
              {STARTERS.map((s, i) => (
                <motion.li key={s.q} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 + i * 0.06, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
                  <button type="button" onClick={() => onAsk(s.q)} disabled={busy}
                    className="flex w-full items-baseline gap-3 rounded-md border border-line px-3 py-2 text-left transition-[border-color,background-color,transform] duration-150 hover:border-line-2 hover:bg-floor-2 active:scale-[0.99]">
                    <span className="mono w-[5.5em] shrink-0 text-[11px] uppercase tracking-wider text-gold">{s.hint}</span>
                    <span className="text-[13.5px] leading-snug text-ink-2">{s.q}</span>
                  </button>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        ) : (
          <ul className="grid gap-5">
            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.li key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className={m.role === "user" ? "flex justify-end" : "flex items-start gap-2.5"}>
                  {m.role === "user" ? (
                    <p className="max-w-[85%] rounded-lg border px-3.5 py-2 text-[14px]" style={{ borderColor: "color-mix(in oklch, var(--color-gold) 40%, transparent)", background: "color-mix(in oklch, var(--color-gold) 9%, var(--color-floor-2))" }}>{m.text}</p>
                  ) : (
                    <>
                      <span className="mt-0.5 shrink-0 overflow-hidden rounded-md border border-line" style={{ width: 44, height: 44, background: "var(--color-well)" }} aria-hidden>
                        <span className="grid size-full place-items-center"><Mascot kind={m.pending ? workerKind : m.role === "error" ? "stamp" : "quill"} mood={m.pending ? "working" : m.role === "error" ? "asleep" : "idle"} size={38} label="" /></span>
                      </span>
                      {m.pending && m.live ? (
                        <div className="min-w-0 max-w-[64ch] rounded-lg border border-line bg-floor-2 px-4 py-3 text-[14px] leading-[1.65]">
                          <Markdown text={partial(m.live, 0, true)} onCite={onCite} activeCite={activeCite} chipColor={() => "var(--color-ink-3)"} />
                          <span aria-hidden className="ml-0.5 inline-block h-[1.05em] w-[7px] translate-y-[3px] bg-gold" style={{ animation: "blink-led .8s steps(2) infinite" }} />
                        </div>
                      ) : m.pending ? (
                        <p className="mono rounded-lg border border-line bg-floor-2 px-3.5 py-2 text-[12px] text-ink-2"><span className="text-gold">&gt;</span> {m.pending}</p>
                      ) : m.role === "error" ? (
                        <p className="rounded-lg border px-3.5 py-2 text-[13.5px]" style={{ borderColor: "var(--color-stamp)", background: "color-mix(in oklch, var(--color-stamp) 10%, var(--color-floor-2))" }}>{m.text}</p>
                      ) : (
                        <Reply m={m} onCite={onCite} activeCite={activeCite} citeColor={citeColor} onAsk={onAsk} busy={busy} onProgress={follow} />
                      )}
                    </>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="m-3 mt-0 flex items-end gap-2 rounded-lg border border-line-2 bg-floor-2 py-1.5 pl-3.5 pr-1.5 transition-colors duration-150 focus-within:border-gold">
        <label htmlFor="q" className="sr-only">Your research question</label>
        <span aria-hidden className="mono py-[7px] text-[14px] text-gold">&gt;</span>
        <textarea id="q" ref={area} value={text} rows={1} placeholder="Ask a research question…" enterKeyHint="send"
          onChange={(e) => { setText(e.target.value); e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 140) + "px"; }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
          className="max-h-[140px] flex-1 resize-none bg-transparent py-1.5 text-[14px] text-ink outline-none placeholder:text-ink-3" />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send question"
          onMouseEnter={() => sendIcon.current?.startAnimation()} onMouseLeave={() => sendIcon.current?.stopAnimation()}
          className="grid size-9 place-items-center rounded-md bg-gold text-hall transition-[opacity,transform] duration-150 active:scale-[0.93] disabled:opacity-25">
          <SendHorizontalIcon ref={sendIcon} size={18} />
        </button>
      </form>
    </section>
  );
}
