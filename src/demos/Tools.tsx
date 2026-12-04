import { defineTool, runToolCalls, toSpecs, type ToolResult } from "agent-tools";
import { useState } from "react";
import { z } from "zod";

const tools = [
  defineTool({
    name: "convert_currency",
    description: "Convert an amount between currencies using fixed demo rates.",
    input: z.object({ amount: z.number().positive(), from: z.enum(["EUR", "USD", "GBP"]), to: z.enum(["EUR", "USD", "GBP"]) }),
    run: ({ amount, from, to }) => {
      const eur = { EUR: 1, USD: 1.08, GBP: 0.85 } as const;
      return { amount: Math.round((amount / eur[from]) * eur[to] * 100) / 100, currency: to };
    },
  }),
  defineTool({
    name: "slow_search",
    description: "A search that takes 3 s; times out after 1 s to show per-call timeouts.",
    input: z.object({ query: z.string().min(2) }),
    timeoutMs: 1000,
    run: async ({ query }, { signal }) => {
      await new Promise((r, j) => {
        const t = setTimeout(r, 3000);
        signal.addEventListener("abort", () => (clearTimeout(t), j(new Error("aborted"))));
      });
      return [`result for ${query}`];
    },
  }),
  defineTool({
    name: "get_order",
    description: "Look up an order by id.",
    input: z.object({ id: z.string().regex(/^ORD-\d{4}$/, "Order ids look like ORD-1234") }),
    run: ({ id }) => {
      if (id === "ORD-0000") throw new Error("Order not found");
      return { id, status: "shipped", eta: "2026-12-06" };
    },
  }),
];

const CALLS = `[
  { "id": "toolu_1", "name": "convert_currency", "input": { "amount": 120, "from": "EUR", "to": "USD" } },
  { "id": "toolu_2", "name": "get_order", "input": { "id": "1234" } },
  { "id": "toolu_3", "name": "get_order", "input": { "id": "ORD-0000" } },
  { "id": "toolu_4", "name": "slow_search", "input": { "query": "lisbon hotels" } },
  { "id": "toolu_5", "name": "book_flight", "input": {} }
]`;

export function ToolsDemo() {
  const [calls, setCalls] = useState(CALLS);
  const [results, setResults] = useState<(ToolResult & { ms?: number })[] | null>(null);
  const [error, setError] = useState("");
  const [running, setRunning] = useState(false);

  const run = async () => {
    setError("");
    setResults(null);
    let parsed;
    try {
      parsed = JSON.parse(calls);
    } catch (e) {
      setError(`Not valid JSON: ${(e as Error).message}`);
      return;
    }
    setRunning(true);
    const timings: number[] = [];
    const out = await runToolCalls(tools, parsed, { onCall: (e) => timings.push(e.ms) });
    setResults(out);
    setRunning(false);
  };

  return (
    <div className="two">
      <div>
        <label className="label" htmlFor="tool-calls">Tool calls from one assistant turn (edit them)</label>
        <textarea id="tool-calls" className="area mono" rows={12} value={calls} onChange={(e) => setCalls(e.target.value)} />
        <button className="primary" disabled={running} onClick={run}>
          {running ? "Running in parallel…" : "runToolCalls()"}
        </button>
        {error && <p className="error">{error}</p>}
        <details>
          <summary>Tool specs sent to the model — toSpecs() (Zod → JSON Schema)</summary>
          <pre className="code">{JSON.stringify(toSpecs(tools), null, 2)}</pre>
        </details>
      </div>
      <div>
        <label className="label">tool_result blocks returned to the model</label>
        {!results && <p className="muted">Run the calls. Every call gets a result — even invalid input, unknown tools, exceptions and timeouts — so the agent loop never breaks and the model can correct itself.</p>}
        <ul className="list">
          {results?.map((r) => (
            <li key={r.tool_use_id}>
              <code>{r.tool_use_id}</code> {r.is_error ? <span className="pill high">is_error</span> : <span className="pill ok">ok</span>}
              <pre className={`code ${r.is_error ? "blocked" : ""}`}>{r.content}</pre>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
