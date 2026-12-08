"use client";

import { animate } from "motion/react";
import { useEffect, useRef, useState } from "react";
import PlugConnectedIcon from "@/icons/plug-connected-icon";
import SatelliteDishIcon from "@/icons/satellite-dish-icon";
import type { AnimatedIconHandle } from "@/icons/types";
import type { Status } from "@/lib/api";

function Counter({ value }: { value: number | undefined }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (value === undefined) return;
    const controls = animate(0, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setShown(Math.round(v)) });
    return () => controls.stop();
  }, [value]);
  return <span className="mono text-ink">{value === undefined ? "--" : shown.toLocaleString()}</span>;
}

function Link({ label, ok, Icon }: { label: string; ok: boolean; Icon: typeof SatelliteDishIcon }) {
  const ref = useRef<AnimatedIconHandle>(null);
  useEffect(() => {
    if (ok) ref.current?.startAnimation();
    else ref.current?.stopAnimation();
  }, [ok]);
  return (
    <div className="flex items-center gap-2" title={`${label} ${ok ? "connected" : "not reachable"}`}>
      <span className={ok ? "text-ok" : "text-stamp"}><Icon ref={ref} size={18} /></span>
      <span className="label">{label}</span>
    </div>
  );
}

export function TopBar({ status, elapsed, running, projector, onProjector }: { status: Status | null; elapsed: number; running: boolean; projector: boolean; onProjector: () => void }) {
  return (
    <header className="relative z-10 flex items-center gap-8 border-b-2 border-line bg-floor/80 px-6 py-3 backdrop-blur">
      <div className="flex items-center gap-3">
        <img src="/mef-logo.png" alt="MEF University" height={26} className="h-[26px] w-auto rounded-sm bg-white p-[3px]" />
        <div>
          <h1 className="display text-[16px] leading-none">Paper Ops</h1>
          <p className="label mt-1.5">NER-25 · Neo4j GraphRAG · LangGraph</p>
        </div>
      </div>

      <dl className="hidden flex-1 items-center gap-7 lg:flex">
        {[
          ["Papers", status?.papers],
          ["Passages", status?.chunks],
          ["Citations", status?.citations],
        ].map(([name, value]) => (
          <div key={name as string} className="flex items-baseline gap-2">
            <dt className="label">{name as string}</dt>
            <dd className="text-sm"><Counter value={value as number | undefined} /></dd>
          </div>
        ))}
        <div className="flex items-baseline gap-2">
          <dt className="label">Model</dt>
          <dd className="mono text-sm text-ink-2">{status?.llm ?? "--"}</dd>
        </div>
      </dl>
      <div className="flex-1 lg:hidden" />

      <div className="flex items-center gap-6">
        <div className="flex items-baseline gap-2">
          <span className="label">Query time</span>
          <span className={`mono w-[4.5ch] text-right text-sm ${running ? "text-gold" : "text-ink-2"}`}>{elapsed.toFixed(1)}s</span>
        </div>
        <Link label="Neo4j" ok={!!status?.neo4j} Icon={PlugConnectedIcon} />
        <Link label="Ollama" ok={!!status?.ollama} Icon={SatelliteDishIcon} />
        <button type="button" onClick={onProjector} aria-pressed={projector} title="Projector mode: full screen, larger type (key P)"
          className="mono flex items-center gap-1.5 rounded-md border border-line-2 px-2.5 py-1 text-[11px] text-ink-2 transition-colors hover:border-gold hover:text-ink aria-pressed:border-gold aria-pressed:text-gold">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
          projector
        </button>
      </div>
    </header>
  );
}
