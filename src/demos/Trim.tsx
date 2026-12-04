import { estimateTokens, trim, type Message } from "convo-trim";
import { useMemo, useState } from "react";
import { agentConversation, validateHistory } from "../lib.ts";

const summary = (m: Message) => {
  if (typeof m.content === "string") return m.content;
  return m.content
    .map((b) => (b.type === "text" ? b.text : b.type === "tool_use" ? `🔧 ${b.name} (${b.id})` : b.type === "tool_result" ? `↩ result for ${b.tool_use_id}` : b.type))
    .join(" · ");
};

export function TrimDemo() {
  const history = useMemo(() => agentConversation(9), []);
  const total = history.reduce((s, m) => s + estimateTokens(m), 0);
  const [budget, setBudget] = useState(Math.round(total * 0.45));
  const [keepFirst, setKeepFirst] = useState(1);

  const result = trim(history, {
    budget,
    keepFirst,
    marker: (n) => ({ role: "user", content: `[${n} earlier messages were removed to fit the context window]` }),
  });
  // Naive approach: keep the last N messages that fit, counting from the end.
  let used = 0;
  let n = 0;
  for (let i = history.length - 1; i >= 0; i--) {
    used += estimateTokens(history[i]!);
    if (used > budget) break;
    n++;
  }
  const naive = history.slice(history.length - n);
  const naiveError = validateHistory(naive);
  const trimError = validateHistory(result.messages);

  return (
    <div>
      <div className="row">
        <label className="label" htmlFor="trim-budget">Token budget: {budget}</label>
        <input id="trim-budget" type="range" min={80} max={total} value={budget} onChange={(e) => setBudget(Number(e.target.value))} />
        <span className="muted small">full history ≈ {total} tokens, {history.length} messages</span>
        <label className="small">
          <input type="checkbox" checked={keepFirst === 1} onChange={(e) => setKeepFirst(e.target.checked ? 1 : 0)} /> pin the task message
        </label>
      </div>
      <div className="two">
        <div>
          <h3>
            Naive <code>slice(-{n})</code>{" "}
            {naiveError ? <span className="pill high">API would reject</span> : <span className="pill ok">valid</span>}
          </h3>
          {naiveError && <p className="error small">{naiveError}</p>}
          <Transcript messages={naive} />
        </div>
        <div>
          <h3>
            <code>trim()</code> — {result.tokens} tokens, {result.dropped} dropped{" "}
            {trimError ? <span className="pill high">{trimError}</span> : <span className="pill ok">valid</span>}
          </h3>
          <Transcript messages={result.messages} />
        </div>
      </div>
    </div>
  );
}

function Transcript({ messages }: { messages: Message[] }) {
  return (
    <ol className="transcript">
      {messages.map((m, i) => (
        <li key={i} className={m.role}>
          <span className="role">{m.role}</span> {summary(m)}
        </li>
      ))}
    </ol>
  );
}
