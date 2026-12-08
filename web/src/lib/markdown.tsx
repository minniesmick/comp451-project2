import type { ReactNode } from "react";

/** Tiny, safe markdown: **bold**, *italic*, lists, and [E3] evidence tags. React escapes everything, so no HTML is injected. */
function inline(text: string, onCite: (id: string) => void, activeCite: string | null, key: string, chipColor: (id: string) => string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /\*\*(.+?)\*\*|(^|[\s(])\*(?!\*)(.+?)(?<!\*)\*(?![*\w])|\[(E\d+)\]/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let n = 0;
  while ((match = pattern.exec(text))) {
    if (match.index > last) out.push(text.slice(last, match.index));
    if (match[1]) out.push(<strong key={`${key}-${n++}`}>{match[1]}</strong>);
    else if (match[3]) { out.push(match[2], <em key={`${key}-${n++}`}>{match[3]}</em>); }
    else if (match[4]) {
      const id = match[4];
      out.push(
        <button key={`${key}-${n++}`} type="button" onClick={() => onCite(id)} aria-pressed={activeCite === id}
          style={{ background: `color-mix(in oklch, ${chipColor(id)} ${activeCite === id ? 90 : 18}%, transparent)`, borderColor: chipColor(id), color: activeCite === id ? "var(--color-hall)" : "var(--color-ink)" }}
          className="mono mx-0.5 inline-block rounded border px-1.5 align-baseline text-[10.5px] font-medium leading-[1.5] transition-[background-color] duration-150">
          {id}
        </button>,
      );
    }
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Markdown({ text, onCite, activeCite, chipColor }: { text: string; onCite: (id: string) => void; activeCite: string | null; chipColor: (id: string) => string }) {
  const blocks: ReactNode[] = [];
  let list: { kind: "ol" | "ul"; items: ReactNode[] } | null = null;
  const flush = () => {
    if (!list) return;
    const Tag = list.kind;
    blocks.push(<Tag key={`l${blocks.length}`}>{list.items}</Tag>);
    list = null;
  };
  text.split("\n").forEach((raw, i) => {
    const line = raw.trimEnd();
    const bullet = line.match(/^[-*]\s+(.*)/);
    const numbered = line.match(/^\d+\.\s+(.*)/);
    if (bullet || numbered) {
      const kind = numbered ? "ol" : "ul";
      if (!list || list.kind !== kind) { flush(); list = { kind, items: [] }; }
      list.items.push(<li key={i}>{inline((bullet || numbered)![1], onCite, activeCite, `i${i}`, chipColor)}</li>);
    } else if (!line.trim()) {
      flush();
    } else {
      flush();
      blocks.push(<p key={i}>{inline(line, onCite, activeCite, `p${i}`, chipColor)}</p>);
    }
  });
  flush();
  return <div className="md">{blocks}</div>;
}
