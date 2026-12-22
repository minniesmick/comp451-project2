import { Play } from "lucide-react";
import { go } from "../App";
import type { Collection } from "../lib/collection";
import type { Research } from "../lib/research";

/** Recorded answers, replayed at their original speed without waiting for the model. */
export default function Demos({ collection, research }: { collection: Collection; research: Research }) {
  const demo = collection.demo;
  return (
    <div className="page narrow">
      <h1>Recorded demos</h1>
      <p className="lead">Real answers of this system, replayed at their original speed. Follow-up questions build on the ones above them.</p>
      {demo && !demo.cached && <p className="notice">No recorded answers yet. Create them with <code>python -m paperagents demo-record</code>.</p>}
      {demo?.cached && demo.questions.map((q, i) => (
        <button key={q} className="demo" style={{ animationDelay: `${i * 60}ms` }} disabled={research.busy} onClick={() => { void research.ask(q, true); go("ask"); }}>
          <Play size={15} /><span>{q}</span>
        </button>
      ))}
    </div>
  );
}
