"use client";

import { motion } from "motion/react";

/**
 * The analysts, as four animal emblems drawn from flat facets in jewel tones, like the crest of a racing team or a private bank.
 * Owl plans, Falcon retrieves, Fox answers, Lynx verifies. Their eyes glow champagne (the product's one accent); a small role chip
 * in the corner carries the job (flow, magnifier, text, shield) so the animal reads as a logo and the job as a feature.
 */
export type MascotKind = "pip" | "scout" | "quill" | "stamp";
export type MascotMood = "idle" | "working" | "done" | "asleep";

type Tones = { light: string; mid: string; dark: string; deep: string; edge: string };
/** Dark-theme tones: facets stay deep and rich, every edge is lit by a thin pale rim so the silhouette holds against the obsidian ground. */
const tones = (hue: number, chroma: number): Tones => ({
  light: `oklch(66% ${chroma * 0.7} ${hue})`, mid: `oklch(49% ${chroma} ${hue})`, dark: `oklch(34% ${chroma * 0.85} ${hue})`, deep: `oklch(21% ${chroma * 0.55} ${hue})`,
  edge: `oklch(84% ${chroma * 0.6} ${hue} / .7)`,
});

export const MASCOT = {
  pip: { name: "Owl", job: "Planner", code: "01", color: "var(--color-pip)", tones: tones(305, 0.1) },
  scout: { name: "Falcon", job: "Retriever", code: "02", color: "var(--color-scout)", tones: tones(205, 0.08) },
  quill: { name: "Fox", job: "Answerer", code: "03", color: "var(--color-quill)", tones: tones(60, 0.11) },
  stamp: { name: "Lynx", job: "Verifier", code: "04", color: "var(--color-stamp)", tones: tones(12, 0.12) },
} as const;

const INK = "oklch(14% 0.025 272)";
const GOLD = "oklch(84% 0.095 86)";
const EASE = [0.16, 1, 0.3, 1] as const;

function Mirror({ children }: { children: React.ReactNode }) {
  return <g transform="translate(100,0) scale(-1,1)">{children}</g>;
}

/** Both sides of a symmetric part: the left drawing and its mirror. */
function Pair({ children }: { children: React.ReactNode }) {
  return <>{children}<Mirror>{children}</Mirror></>;
}

/** A glowing eye: champagne iris, slit or round pupil, a highlight. Closes when asleep, narrows when done, scans while working. */
function Eye({ cx, cy, rx, ry, tilt, slit, mood, mirror }: { cx: number; cy: number; rx: number; ry: number; tilt: number; slit: boolean; mood: MascotMood; mirror?: boolean }) {
  const x = mirror ? 100 - cx : cx;
  const angle = mirror ? -tilt : tilt;
  const scan = mood === "working";
  if (mood === "asleep") return <path d={`M${x - rx} ${cy} Q${x} ${cy + ry * 0.9} ${x + rx} ${cy}`} fill="none" stroke={INK} strokeWidth="2.4" strokeLinecap="round" transform={`rotate(${angle} ${x} ${cy})`} />;
  return (
    <g transform={`rotate(${angle} ${x} ${cy})`}>
      <motion.g style={{ transformOrigin: `${x}px ${cy}px` }} animate={mood === "done" ? { scaleY: 0.45 } : { scaleY: [1, 1, 0.08, 1] }}
        transition={mood === "done" ? { duration: 0.3 } : { duration: scan ? 2.6 : 5, repeat: Infinity, times: [0, 0.93, 0.965, 1] }}>
        <ellipse cx={x} cy={cy} rx={rx + 1.6} ry={ry + 1.6} fill={INK} />
        <motion.ellipse cx={x} cy={cy} rx={rx} ry={ry} fill={GOLD} animate={scan ? { opacity: [0.75, 1, 0.75] } : { opacity: 1 }} transition={{ duration: 0.8, repeat: scan ? Infinity : 0 }} />
        <motion.g animate={scan ? { x: [-rx * 0.35, rx * 0.35, -rx * 0.35] } : { x: 0 }} transition={{ duration: 1.5, repeat: scan ? Infinity : 0, ease: "easeInOut" }}>
          {slit ? <ellipse cx={x} cy={cy} rx={rx * 0.22} ry={ry * 0.92} fill={INK} /> : <circle cx={x} cy={cy} r={Math.min(rx, ry) * 0.5} fill={INK} />}
        </motion.g>
        <circle cx={x - rx * 0.32} cy={cy - ry * 0.32} r={Math.max(1, rx * 0.17)} fill="white" opacity=".9" />
      </motion.g>
    </g>
  );
}

function Owl({ t, mood }: { t: Tones; mood: MascotMood }) {
  const twitch = mood === "working";
  return (
    <>
      <Pair>
        <motion.g style={{ transformOrigin: "30px 24px" }} animate={{ rotate: twitch ? [0, -6, 0, -3, 0] : [0, 0, -4, 0] }} transition={{ duration: twitch ? 1.2 : 7, repeat: Infinity, times: twitch ? undefined : [0, 0.9, 0.94, 1] }}>
          <path d="M19 36 L12 8 L38 24 Z" fill={t.dark} stroke={t.edge} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M20 30 L16 14 L31 25 Z" fill={t.mid} />
        </motion.g>
      </Pair>
      <path d="M17 46 C17 25 30 14 50 14 C70 14 83 25 83 46 C83 68 69 85 50 92 C31 85 17 68 17 46 Z" fill={t.mid} stroke={t.edge} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M50 14 L38 26 L50 36 L62 26 Z" fill={t.dark} />
      <Pair><circle cx="35" cy="47" r="17" fill={t.light} stroke={t.edge} strokeWidth="1.3" /><path d="M20 40 Q35 30 50 38" fill="none" stroke={t.dark} strokeWidth="2.4" strokeLinecap="round" /></Pair>
      <path d="M50 53 L43 64 L50 76 L57 64 Z" fill={GOLD} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M36 80 L50 90 L64 80" fill="none" stroke={t.dark} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <Eye cx={35} cy={47} rx={9} ry={9} tilt={0} slit={false} mood={mood} /><Eye cx={35} cy={47} rx={9} ry={9} tilt={0} slit={false} mood={mood} mirror />
    </>
  );
}

/** The falcon: a hooded brow, a hooked gold beak and the dark tear mark under each eye. */
function Falcon({ t, mood }: { t: Tones; mood: MascotMood }) {
  const twitch = mood === "working";
  return (
    <>
      <motion.path d="M42 14 L50 0 L58 14 Z" fill={t.dark} stroke={t.edge} strokeWidth="1.3" strokeLinejoin="round" style={{ transformOrigin: "50px 14px" }} animate={{ rotate: twitch ? [0, -5, 4, 0] : [0, 0, 3, 0] }} transition={{ duration: twitch ? 0.9 : 6, repeat: Infinity, times: twitch ? undefined : [0, 0.9, 0.95, 1] }} />
      <path d="M25 32 C27 19 38 13 50 13 C62 13 73 19 75 32 L77 56 C77 74 65 89 50 95 C35 89 23 74 23 56 Z" fill={t.mid} stroke={t.edge} strokeWidth="1.5" strokeLinejoin="round" />
      <Pair><path d="M23 56 L38 50 L46 84 L50 95 C35 89 23 74 23 56 Z" fill={t.light} opacity=".85" /><path d="M38 50 L46 84" stroke={t.edge} strokeWidth="1" opacity=".5" /></Pair>
      <path d="M24 38 L50 28 L76 38 L74 47 L50 40 L26 47 Z" fill={t.deep} stroke={t.edge} strokeWidth="1.2" strokeLinejoin="round" />
      <Pair><path d="M34 54 L28 74 L40 66 Z" fill={t.deep} /></Pair>
      <path d="M42 54 L58 54 L54 72 L50 80 L46 72 Z" fill={GOLD} stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M46 72 Q50 80 54 72 Q54 84 50 90 Q47 84 46 72 Z" fill="oklch(70% 0.1 80)" stroke={INK} strokeWidth="1.1" strokeLinejoin="round" />
      <path d="M47 59 h1.6 M52.4 59 h1.6" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />
      <Eye cx={37} cy={46} rx={7} ry={5.6} tilt={-9} slit={false} mood={mood} /><Eye cx={37} cy={46} rx={7} ry={5.6} tilt={-9} slit={false} mood={mood} mirror />
    </>
  );
}

function Fox({ t, mood }: { t: Tones; mood: MascotMood }) {
  const twitch = mood === "working";
  return (
    <>
      <Pair>
        <motion.g style={{ transformOrigin: "30px 34px" }} animate={{ rotate: twitch ? [0, -7, 2, -4, 0] : [0, 0, -5, 0] }} transition={{ duration: twitch ? 1 : 6.5, repeat: Infinity, times: twitch ? undefined : [0, 0.9, 0.94, 1] }}>
          <path d="M14 6 L42 30 L16 46 Z" fill={t.dark} stroke={t.edge} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M19 17 L34 30 L20 38 Z" fill={INK} opacity=".75" />
        </motion.g>
      </Pair>
      <path d="M16 44 L50 30 L84 44 L74 70 L50 94 L26 70 Z" fill={t.mid} stroke={t.edge} strokeWidth="1.5" strokeLinejoin="round" />
      <Pair><path d="M16 44 L36 56 L50 94 L26 70 Z" fill={t.light} opacity=".85" /><path d="M36 56 L50 94" stroke={t.edge} strokeWidth="1" opacity=".5" /></Pair>
      <path d="M50 30 L38 46 L50 58 L62 46 Z" fill={t.dark} />
      <path d="M50 78 L44 86 L50 94 L56 86 Z" fill={INK} />
      <Eye cx={33} cy={51} rx={8.5} ry={4.6} tilt={12} slit mood={mood} /><Eye cx={33} cy={51} rx={8.5} ry={4.6} tilt={12} slit mood={mood} mirror />
    </>
  );
}

function Lynx({ t, mood }: { t: Tones; mood: MascotMood }) {
  const twitch = mood === "working";
  return (
    <>
      <Pair>
        <motion.g style={{ transformOrigin: "32px 24px" }} animate={{ rotate: twitch ? [0, -6, 2, -3, 0] : [0, 0, -4, 0] }} transition={{ duration: twitch ? 1.1 : 7.5, repeat: Infinity, times: twitch ? undefined : [0, 0.9, 0.94, 1] }}>
          <path d="M24 34 L19 4 L44 22 Z" fill={t.dark} stroke={t.edge} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M19 4 L18 -3 M19 4 L24 -2" stroke={t.edge} strokeWidth="2" strokeLinecap="round" />
        </motion.g>
      </Pair>
      <path d="M22 38 C22 26 34 19 50 19 C66 19 78 26 78 38 L86 60 L70 90 L50 86 L30 90 L14 60 Z" fill={t.mid} stroke={t.edge} strokeWidth="1.5" strokeLinejoin="round" />
      <Pair><path d="M22 40 L8 48 L18 54 L6 62 L19 66 L14 74 L32 82 L34 56 Z" fill={t.light} opacity=".85" stroke={t.edge} strokeWidth="1.2" strokeLinejoin="round" /></Pair>
      <path d="M50 19 L40 36 L50 46 L60 36 Z" fill={t.dark} />
      <path d="M43 62 L57 62 L50 72 Z" fill={INK} /><path d="M50 72 L50 80 M44 82 Q50 86 56 82" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
      <Eye cx={37} cy={50} rx={8} ry={4.8} tilt={-6} slit mood={mood} /><Eye cx={37} cy={50} rx={8} ry={4.8} tilt={-6} slit mood={mood} mirror />
    </>
  );
}

/** The job, as a small gold line icon on a dark chip: planning flow, magnifier, text, shield. */
function RoleChip({ kind, mood }: { kind: MascotKind; mood: MascotMood }) {
  const working = mood === "working";
  const done = mood === "done";
  return (
    <g>
      <motion.circle cx="84" cy="88" r="12" fill="oklch(13% 0.02 272)" stroke={GOLD} strokeWidth="1.6" animate={working ? { r: [12, 13.4, 12], opacity: 1 } : { r: 12, opacity: done ? 1 : 0.9 }} transition={{ duration: 1, repeat: working ? Infinity : 0 }} />
      <g fill="none" stroke={GOLD} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        {kind === "pip" && <><circle cx="78" cy="92" r="1.8" fill={GOLD} /><circle cx="84" cy="84" r="1.8" fill={GOLD} /><circle cx="90" cy="92" r="1.8" fill={GOLD} /><path d="M79.5 90.5 L82.6 85.6 M85.4 85.6 L88.5 90.5" /></>}
        {kind === "scout" && <><circle cx="83" cy="87" r="4.6" /><path d="M86.5 90.5 L90.5 94.5" /></>}
        {kind === "quill" && <><path d="M77.5 83 h13" /><path d="M77.5 88 h13" /><motion.path d="M77.5 93 h8" animate={working ? { pathLength: [0.2, 1, 0.2] } : { pathLength: 1 }} transition={{ duration: 1.2, repeat: working ? Infinity : 0 }} /></>}
        {kind === "stamp" && <><path d="M84 81.5 L91 84.2 V89 C91 92.6 88 95.2 84 96.5 C80 95.2 77 92.6 77 89 V84.2 Z" /><path d="M80.6 88.6 L83.2 91.2 L87.6 86" /></>}
      </g>
    </g>
  );
}

export function Mascot({ kind, mood, size = 84, label }: { kind: MascotKind; mood: MascotMood; size?: number; label?: string }) {
  const m = MASCOT[kind];
  const sleeping = mood === "asleep";
  const working = mood === "working";
  const Animal = { pip: Owl, scout: Falcon, quill: Fox, stamp: Lynx }[kind];
  return (
    <motion.svg viewBox="0 0 100 104" width={size} height={size * 1.04} role="img" aria-label={label ?? `${m.name}, ${m.job}, ${mood}`} style={{ overflow: "visible" }}
      animate={working ? { y: [0, -1.4, 0] } : mood === "done" ? { y: [0, -4, 0] } : sleeping ? { y: 2 } : { y: [0, -1, 0] }}
      transition={working ? { duration: 0.9, repeat: Infinity, ease: "easeInOut" } : mood === "done" ? { duration: 0.5, ease: EASE } : sleeping ? { duration: 0.6 } : { duration: 4, repeat: Infinity, ease: "easeInOut" }}>
      <g opacity={sleeping ? 0.78 : 1}>
        <Animal t={m.tones} mood={mood} />
      </g>
      {working && <motion.ellipse cx="50" cy="52" rx="34" ry="38" fill={GOLD} animate={{ opacity: [0, 0.1, 0] }} transition={{ duration: 1.2, repeat: Infinity }} />}
      <RoleChip kind={kind} mood={mood} />
      {sleeping && [0, 1].map((i) => (
        <motion.text key={i} x={74 + i * 8} y={18 - i * 8} fontSize={9 + i * 3} fontWeight={700} fill="var(--color-ink-3)" fontFamily="var(--font-mono)"
          animate={{ y: [18 - i * 8, 8 - i * 8], opacity: [0, 1, 0] }} transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.9 }}>z</motion.text>
      ))}
      {mood === "done" && (
        <motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 22 }} style={{ transformOrigin: "86px 12px" }}>
          <rect x="76" y="2" width="20" height="20" rx="5" fill="var(--color-ok)" stroke={INK} strokeWidth="2" />
          <path d="M80.5 12.5 l4 4 l7 -8" fill="none" stroke={INK} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </motion.g>
      )}
    </motion.svg>
  );
}
