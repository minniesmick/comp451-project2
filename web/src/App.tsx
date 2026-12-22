import { BookOpen, ChartColumn, Command, Lock, MessageSquare, Moon, Play, Presentation, Share2, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { useCollection } from "./lib/collection";
import { useResearch } from "./lib/research";
import Ask from "./views/Ask";
import Demos from "./views/Demos";
import Graph from "./views/Graph";
import Insights from "./views/Insights";
import Library from "./views/Library";
import PaperPage from "./views/PaperPage";
import Present from "./views/Present";

const NAV = [
  { route: "ask", label: "Ask", Icon: MessageSquare },
  { route: "library", label: "Library", Icon: BookOpen },
  { route: "graph", label: "Graph", Icon: Share2 },
  { route: "insights", label: "Insights", Icon: ChartColumn },
  { route: "demos", label: "Demos", Icon: Play },
];

export const go = (route: string) => { window.location.hash = route; };

function useRoute() {
  const read = () => window.location.hash.slice(1) || "ask";
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const change = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const [name, arg] = route.split("/");
  return { name, arg };
}

export default function App() {
  const { name, arg } = useRoute();
  const collection = useCollection();
  const research = useResearch();
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") ?? "night");
  const [palette, setPalette] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((open) => !open); }
      else if (e.key === "Escape") setPalette(false);
      else if (e.key === "/" && !typing) { e.preventDefault(); go("ask"); setTimeout(() => document.getElementById("question")?.focus(), 30); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  const { status } = collection;
  const years = collection.papers.map((p) => p.year);
  if (name === "present") return <Present collection={collection} />;

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="#ask">Veritas<b>.</b></a>
        {years.length > 0 && <span className="badge">{collection.papers.length} papers · {Math.min(...years)}–{Math.max(...years)}</span>}
        <nav>
          {NAV.map(({ route, label, Icon }) => (
            <a key={route} href={`#${route}`} aria-current={name === route || (route === "library" && name === "paper") ? "page" : undefined}><Icon size={15} />{label}</a>
          ))}
        </nav>
        <div className="status" title={status ? `${status.llm} · ${status.embedder}` : "Checking local services"}>
          <i className="dot" style={{ background: status?.neo4j ? "var(--ok)" : "var(--danger)" }} />Neo4j
          <i className="dot" style={{ background: status?.ollama ? "var(--ok)" : "var(--danger)" }} />Local LLM
          <Lock size={13} />On-device
        </div>
        <button className="icon" onClick={() => setPalette(true)} aria-label="Commands (Ctrl K)" title="Commands (Ctrl K)"><Command size={16} /></button>
        <button className="icon" onClick={() => setTheme(theme === "night" ? "paper" : "night")} aria-label={theme === "night" ? "Ivory theme" : "Night theme"}>{theme === "night" ? <Sun size={16} /> : <Moon size={16} />}</button>
        <button className="ghost" onClick={() => go("present")}><Presentation size={15} />Present</button>
      </header>

      {collection.error && (
        <div className="banner" role="alert">
          The local API did not answer: {collection.error}. Start it with <code>python -m paperagents serve</code>.
          <button className="ghost" onClick={collection.reload}>Retry</button>
        </div>
      )}

      <main>
        {name === "library" ? <Library collection={collection} />
          : name === "paper" ? <PaperPage key={arg} id={Number(arg)} collection={collection} research={research} />
          : name === "graph" ? <Graph key={arg ?? "hub"} focus={arg ? Number(arg) : undefined} collection={collection} />
          : name === "insights" ? <Insights collection={collection} />
          : name === "demos" ? <Demos collection={collection} research={research} />
          : <Ask collection={collection} research={research} />}
      </main>

      {palette && <Palette collection={collection} close={() => setPalette(false)} />}
    </div>
  );
}

function Palette({ collection, close }: { collection: ReturnType<typeof useCollection>; close: () => void }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const commands = [
    ...NAV.map((n) => ({ label: `Go to ${n.label}`, route: n.route })),
    { label: "Presentation mode", route: "present" },
    ...collection.papers.map((p) => ({ label: `${p.short} · ${p.title}`, route: `paper/${p.id}` })),
  ].filter((c) => c.label.toLowerCase().includes(query.toLowerCase())).slice(0, 9);
  const run = (route: string) => { go(route); close(); };
  return (
    <div className="veil" onClick={close}>
      <div className="palette" role="dialog" aria-label="Commands" onClick={(e) => e.stopPropagation()}>
        <input autoFocus value={query} placeholder="Jump to a view or a paper…" aria-label="Search commands"
          onChange={(e) => { setQuery(e.target.value); setSelected(0); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setSelected((n) => Math.min(n + 1, commands.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setSelected((n) => Math.max(n - 1, 0)); }
            if (e.key === "Enter" && commands[selected]) run(commands[selected].route);
          }} />
        {commands.map((c, i) => <button key={c.route} aria-selected={i === selected} onClick={() => run(c.route)}>{c.label}</button>)}
        {!commands.length && <p>Nothing matches “{query}”.</p>}
      </div>
    </div>
  );
}
