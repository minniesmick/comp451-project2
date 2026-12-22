import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect, useState } from "react";
import { go } from "../App";
import { GROUPS, groupOf, type Collection } from "../lib/collection";
import { percent, secs } from "../ui";

/** Four slides with large type for a projector, all figures from the backend. Arrows move, Escape leaves. */
export default function Present({ collection }: { collection: Collection }) {
  const [slide, setSlide] = useState(0);
  const { papers, citedBy, insights, status } = collection;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") go("ask");
      if (e.key === "ArrowRight") setSlide((s) => Math.min(3, s + 1));
      if (e.key === "ArrowLeft") setSlide((s) => Math.max(0, s - 1));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const hub = [...papers].sort((a, b) => (citedBy.get(b.id)?.length ?? 0) - (citedBy.get(a.id)?.length ?? 0))[0];
  const citing = hub ? (citedBy.get(hub.id) ?? []).map((id) => collection.byId.get(id)!) : [];
  const evaluation = insights?.evaluation;
  const titles = ["The collection", `Who builds on ${hub?.short ?? "…"}`, "Datasets the field returns to", "Can the answers be trusted?"];
  const rows = (items: [string, number, string][]) => {
    const most = Math.max(1, ...items.map((i) => i[1]));
    return <div className="slide-bars">{items.map(([label, n, color]) => <div key={label}><span>{label}</span><span><b style={{ width: `${(n / most) * 100}%`, background: color }} /></span><strong>{n}</strong></div>)}</div>;
  };

  return (
    <div className="present">
      <header><span className="brand">Veritas<b>.</b></span><span>{slide + 1} of 4</span><button className="ghost" onClick={() => go("ask")}><X size={15} />Exit (Esc)</button></header>
      <section key={slide}>
        <h1>{titles[slide]}</h1>
        {slide === 0 && <><p>{papers.length} peer-reviewed papers on named entity recognition · {status?.chunks} passages · {status?.citations} citation links</p>{rows(GROUPS.map((g) => [g.short, papers.filter((p) => p.group === g.name).length, g.color]))}</>}
        {slide === 1 && <><p><em>{citing.length} of {papers.length}</em> papers cite it.</p>{rows(GROUPS.map((g) => [groupOf({ group: g.name }).short, citing.filter((p) => p.group === g.name).length, g.color]))}</>}
        {slide === 2 && <><p>Number of papers that mention each dataset.</p>{rows((insights?.datasets ?? []).slice(0, 5).map((d) => [d.name, d.papers, "var(--data)"]))}</>}
        {slide === 3 && evaluation && (
          <dl>
            <div><dd>{percent(evaluation.retrieved)}</dd><dt>correct paper retrieved</dt></div>
            <div><dd>{percent(evaluation.verified)}</dd><dt>sentences verified</dt></div>
            <div><dd>{secs(evaluation.median_seconds)}</dd><dt>median answer time</dt></div>
            <p>Measured on {evaluation.questions} questions, on this machine.</p>
          </dl>
        )}
      </section>
      <footer>
        <button className="ghost" disabled={slide === 0} onClick={() => setSlide(slide - 1)}><ChevronLeft size={18} />Previous</button>
        <button className="ghost" disabled={slide === 3} onClick={() => setSlide(slide + 1)}>Next<ChevronRight size={18} /></button>
      </footer>
    </div>
  );
}
