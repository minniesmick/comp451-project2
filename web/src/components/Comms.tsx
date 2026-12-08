"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import SendHorizontalIcon from "@/icons/send-horizontal-icon";
import type { AnimatedIconHandle } from "@/icons/types";
import type { Citation, Verification } from "@/lib/api";
import { Markdown } from "@/lib/markdown";

export interface Message {
  id: number;
  role: "user" | "bot" | "error";
  text: string;
  citations?: Citation[];
  verification?: Verification;
  next?: string[];
  pending?: string;
}

const STARTERS = [
  "I want to explore research papers about named entity recognition",
  "How do BERT and LUKE differ in how they represent entities?",
  "Which datasets are used to evaluate nested NER, and with what results?",
  "What limitations do the authors report for biomedical NER models?",
];

export function Comms({ messages, busy, activeCite, onCite, onAsk }: {
  messages: Message[]; busy: boolean; activeCite: string | null; onCite: (id: string) => void; onAsk: (q: string) => void;
}) {
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const sendIcon = useRef<AnimatedIconHandle>(null);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages]);
  useEffect(() => { if (!busy) area.current?.focus(); }, [busy]);

  const submit = () => {
    const q = text.trim();
    if (!q || busy) return;
    setText("");
    if (area.current) area.current.style.height = "";
    onAsk(q);
  };

  return (
    <section className="panel flex min-h-0 flex-col" aria-label="Conversation">
      <h2 className="label px-4 pt-3.5">Comms · ask the agents</h2>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4" role="log" aria-live="polite">
        {messages.length === 0 ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }} className="pt-[4vh]">
            <h3 className="max-w-[16ch] text-[28px] font-semibold leading-[1.08] tracking-[-0.03em] text-balance">Ask about 25 papers on named entity recognition</h3>
            <p className="mt-3 max-w-[46ch] text-[14.5px] text-ink-2">Answers are built from a knowledge graph and the paper texts. Each claim points to the passage it came from.</p>
            <ul className="mt-6 grid gap-2">
              {STARTERS.map((s, i) => (
                <motion.li key={s} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.07, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}>
                  <button type="button" onClick={() => onAsk(s)} disabled={busy}
                    className="w-full rounded-lg border border-rule bg-void/40 px-3.5 py-2.5 text-left text-[14px] text-ink-2 transition-[border-color,color,transform] duration-150 hover:border-signal hover:text-ink active:scale-[0.985]">{s}</button>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        ) : (
          <ul className="grid gap-5">
            <AnimatePresence initial={false}>
              {messages.map((m) => (
                <motion.li key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className={m.role === "user" ? "flex justify-end" : ""}>
                  {m.role === "user" ? (
                    <p className="max-w-[85%] rounded-2xl rounded-br-sm bg-signal-dim/55 px-3.5 py-2 text-[14.5px]">{m.text}</p>
                  ) : m.role === "error" ? (
                    <p className="text-[14px] text-alert">{m.text}</p>
                  ) : m.pending ? (
                    <p className="mono flex items-center gap-2.5 text-[12.5px] text-ink-3">
                      <motion.span className="size-1.5 rounded-full bg-signal" animate={{ opacity: [1, 0.2, 1] }} transition={{ duration: 1.1, repeat: Infinity }} />{m.pending}
                    </p>
                  ) : (
                    <motion.div initial={{ clipPath: "inset(0 0 100% 0)" }} animate={{ clipPath: "inset(0 0 0% 0)" }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                      className="max-w-[62ch] text-[14.5px] leading-[1.6]">
                      <Markdown text={m.text} onCite={onCite} activeCite={activeCite} />
                      {m.verification && (
                        <p className={`mono mt-3 text-[11.5px] ${m.verification.unsupported.length ? "text-amber" : "text-ok"}`}>
                          {m.verification.supported}/{m.verification.checked} sentences verified against evidence{m.verification.removed ? ` · ${m.verification.removed} removed` : ""}
                        </p>
                      )}
                      {m.next && m.next.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-2">
                          {m.next.map((q) => (
                            <button key={q} type="button" onClick={() => onAsk(q)} disabled={busy}
                              className="rounded-full border border-rule px-3 py-1 text-[13px] text-ink-2 transition-[border-color,color,transform] duration-150 hover:border-signal hover:text-ink active:scale-[0.97]">{q}</button>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="m-3 mt-0 flex items-end gap-2 rounded-xl border border-rule bg-void/60 py-2 pl-3.5 pr-2 transition-colors duration-150 focus-within:border-signal">
        <label htmlFor="q" className="sr-only">Your research question</label>
        <textarea id="q" ref={area} value={text} rows={1} placeholder="Ask a research question…" enterKeyHint="send"
          onChange={(e) => { setText(e.target.value); e.target.style.height = "auto"; e.target.style.height = Math.min(e.target.scrollHeight, 140) + "px"; }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
          className="max-h-[140px] flex-1 resize-none bg-transparent py-1.5 text-[14.5px] text-ink outline-none placeholder:text-ink-3" />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Send question"
          onMouseEnter={() => sendIcon.current?.startAnimation()} onMouseLeave={() => sendIcon.current?.stopAnimation()}
          className="grid size-9 place-items-center rounded-lg bg-signal text-void transition-[opacity,transform] duration-150 active:scale-[0.94] disabled:opacity-30">
          <SendHorizontalIcon ref={sendIcon} size={18} />
        </button>
      </form>
    </section>
  );
}
