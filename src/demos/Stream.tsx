import { useRef, useState } from "react";
import { sse } from "stream-lines";
import { useStreamingText } from "use-streaming-text";
import { burstyChunks, sseStream } from "../lib.ts";
import { useOpenRouterKey } from "../key.ts";

const ANSWER = `Streaming answers arrive in **bursts**: nothing for 600 ms, then forty characters at once. Rendering each chunk as it lands makes text stutter and jump.

\`use-streaming-text\` keeps a small backlog and reveals it at a steady pace that speeds up when it falls behind, so the reader sees smooth typing — and it never cuts a word, an emoji 👩‍💻 or a surrogate pair in half.

Underneath, \`stream-lines\` turns the raw bytes into SSE events even when a frame is split across two network reads.`;

export function StreamDemo() {
  const [raw, setRaw] = useState("");
  const [done, setDone] = useState(true);
  const [frames, setFrames] = useState(0);
  const [source, setSource] = useState<"simulated" | "openrouter">("simulated");
  const [error, setError] = useState("");
  const [prompt, setPrompt] = useState("In 80 words, explain why streaming LLM output feels faster to users.");
  const { key } = useOpenRouterKey();
  const abort = useRef<AbortController | null>(null);
  const { visible, isRevealing } = useStreamingText(raw, done);

  const start = async () => {
    abort.current?.abort();
    const ac = new AbortController();
    abort.current = ac;
    setRaw("");
    setFrames(0);
    setError("");
    setDone(false);
    try {
      let body: ReadableStream<Uint8Array>;
      if (source === "simulated") {
        body = sseStream(burstyChunks(ANSWER, Date.now() % 1000), 7, ac.signal);
      } else {
        const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
          method: "POST",
          signal: ac.signal,
          headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "X-Title": "LLM toolkit playground" },
          body: JSON.stringify({ model: "openrouter/free", stream: true, max_tokens: 400, messages: [{ role: "user", content: prompt }] }),
        });
        if (!res.ok || !res.body) throw new Error(res.status === 401 ? "OpenRouter rejected the key." : `OpenRouter error ${res.status}`);
        body = res.body;
      }
      for await (const e of sse(body)) {
        if (e.data === "[DONE]") break;
        const data = JSON.parse(e.data) as { delta?: string; choices?: { delta?: { content?: string } }[] };
        const delta = data.delta ?? data.choices?.[0]?.delta?.content ?? "";
        setFrames((f) => f + 1);
        if (delta) setRaw((r) => r + delta);
      }
    } catch (e) {
      if (!ac.signal.aborted) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDone(true);
    }
  };

  return (
    <div>
      <div className="row">
        <div className="segmented">
          <button className={source === "simulated" ? "on" : ""} onClick={() => setSource("simulated")}>
            Simulated bursty network
          </button>
          <button className={source === "openrouter" ? "on" : ""} onClick={() => setSource("openrouter")} disabled={!key}>
            Real model (OpenRouter){!key && " — add a key"}
          </button>
        </div>
        <button className="primary inline" onClick={start}>
          {done ? "Stream" : "Restart"}
        </button>
        <span className="muted small">{frames} SSE events parsed</span>
      </div>
      {source === "openrouter" && <input className="input" aria-label="Prompt" value={prompt} onChange={(e) => setPrompt(e.target.value)} />}
      {error && <p className="error">{error}</p>}
      <div className="two">
        <div>
          <h3>Raw chunks as they land</h3>
          <div className="pane">{raw || <span className="muted">Press Stream.</span>}</div>
        </div>
        <div>
          <h3>
            useStreamingText() {isRevealing && <span className="pill low">revealing</span>}
          </h3>
          <div className="pane">
            {visible}
            {isRevealing && <span className="caret" />}
          </div>
        </div>
      </div>
    </div>
  );
}
