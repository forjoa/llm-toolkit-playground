import { useEffect, useState, type ComponentType } from "react";
import { EvalsDemo } from "./demos/Evals.tsx";
import { GuardDemo } from "./demos/Guard.tsx";
import { JsonDemo } from "./demos/Json.tsx";
import { QueueDemo } from "./demos/Queue.tsx";
import { ResilienceDemo } from "./demos/Resilience.tsx";
import { StreamDemo } from "./demos/Stream.tsx";
import { ToolsDemo } from "./demos/Tools.tsx";
import { TrimDemo } from "./demos/Trim.tsx";
import { useOpenRouterKey } from "./key.ts";
import { SNIPPETS } from "./snippets.ts";

interface Demo {
  id: string;
  lib: string;
  title: string;
  pitch: string;
  Component: ComponentType;
}


export const DEMOS: Demo[] = [
  { id: "guard", lib: "prompt-guard", title: "Prompt-injection guard", pitch: "Flag and fence instructions hidden in tool results, web pages and emails before your agent reads them.", Component: GuardDemo },
  { id: "json", lib: "llm-json", title: "Reliable JSON from LLMs", pitch: "Extract, repair and validate the JSON models actually return: prose, fences, trailing commas, truncation.", Component: JsonDemo },
  { id: "trim", lib: "convo-trim", title: "Context-window trimming", pitch: "Fit a history to a token budget without orphaning tool results — the request the API rejects.", Component: TrimDemo },
  { id: "stream", lib: "stream-lines + use-streaming-text", title: "Smooth streaming", pitch: "Parse SSE robustly and turn bursty network chunks into steady, readable typing.", Component: StreamDemo },
  { id: "resilience", lib: "llm-resilience", title: "Retries, fallbacks, circuit breakers", pitch: "Keep answering when a provider is rate-limited or down, without hammering it.", Component: ResilienceDemo },
  { id: "tools", lib: "agent-tools", title: "Type-safe agent tools", pitch: "Zod-validated tools that run in parallel with timeouts and always return a result the model can use.", Component: ToolsDemo },
  { id: "evals", lib: "llm-eval-kit", title: "Prompt regression evals", pitch: "Grade two prompt versions on the same cases and see exactly what a change fixed or broke.", Component: EvalsDemo },
  { id: "queue", lib: "rn-offline-queue", title: "Offline-first job queue", pitch: "Persisted, retried, ordered jobs for mobile apps that lose signal.", Component: QueueDemo },
];

const fromHash = () => DEMOS.find((d) => `#${d.id}` === location.hash)?.id ?? DEMOS[0]!.id;

export function App() {
  const [active, setActive] = useState(fromHash);
  const { key, setKey } = useOpenRouterKey();
  useEffect(() => {
    const on = () => setActive(fromHash());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  const demo = DEMOS.find((d) => d.id === active)!;

  return (
    <div className="layout">
      <aside className="side">
        <div className="brand">🧰 LLM toolkit</div>
        <p className="muted small">Small, tested TypeScript libraries for production LLM apps. Every demo runs in your browser.</p>
        <nav>
          {DEMOS.map((d) => (
            <a key={d.id} href={`#${d.id}`} className={d.id === active ? "on" : ""}>
              <span>{d.title}</span>
              <code>{d.lib}</code>
            </a>
          ))}
        </nav>
        <div className="keybox">
          <label className="label" htmlFor="key">
            OpenRouter key <span className="muted">(optional)</span>
          </label>
          <input id="key" className="input mono" type="password" placeholder="sk-or-v1-…" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" />
          <p className="muted small">
            Unlocks live free models in the streaming and eval demos. Stays in this browser, sent only to OpenRouter.{" "}
            <a href="https://openrouter.ai/keys" target="_blank" rel="noreferrer">
              Get one free
            </a>
            .
          </p>
        </div>
        <p className="small">
          <a href="https://github.com/forjoa/llm-toolkit-playground">Source</a> · <a href="https://github.com/forjoa">github.com/forjoa</a>
        </p>
      </aside>
      <main className="main">
        <header>
          <code className="lib">
            npm i github:forjoa/{demo.lib.split(" + ")[0]}
            {demo.lib.includes("+") && ` github:forjoa/${demo.lib.split(" + ")[1]}`}
          </code>
          <h1>{demo.title}</h1>
          <p className="lead">{demo.pitch}</p>
          <p className="small">
            {demo.lib.split(" + ").map((l) => (
              <a key={l} href={`https://github.com/forjoa/${l}`} className="repo">
                {l} on GitHub ↗
              </a>
            ))}
          </p>
        </header>
        <section className="card">
          <demo.Component key={demo.id} />
        </section>
        <Usage libs={demo.lib.split(" + ")} />
      </main>
    </div>
  );
}

function Usage({ libs }: { libs: string[] }) {
  const [copied, setCopied] = useState<string | null>(null);
  return (
    <section className="card usage">
      <h2>Use it in your app</h2>
      {libs.map((lib) => (
        <div key={lib}>
          <div className="usage-head">
            <code>{lib}</code>
            <button
              className="chip"
              onClick={() => {
                void navigator.clipboard?.writeText(SNIPPETS[lib] ?? "").then(() => {
                  setCopied(lib);
                  setTimeout(() => setCopied(null), 1500);
                });
              }}
            >
              {copied === lib ? "Copied" : "Copy"}
            </button>
          </div>
          <pre className="code">{SNIPPETS[lib]}</pre>
        </div>
      ))}
      <p className="muted small">From each library's README. Install with the command at the top of the page.</p>
    </section>
  );
}
