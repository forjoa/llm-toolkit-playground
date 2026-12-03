import { compare, formatReport, includesAll, runEval, type Case, type Report } from "llm-eval-kit";
import { useState } from "react";
import { useOpenRouterKey } from "../key.ts";

/** Support-reply cases: the grader checks the reply mentions the facts that matter. */
const CASES: Case[] = [
  { id: "refund-window", input: "Can I get a refund on my annual plan after 10 days?", expected: ["14 days", "refund"], tags: ["billing"] },
  { id: "refund-late", input: "I bought the annual plan 2 months ago, refund?", expected: ["14 days"], tags: ["billing"] },
  { id: "export", input: "How do I export my notes?", expected: ["Settings", "Export"], tags: ["product"] },
  { id: "delete", input: "If I delete my account, how long until my data is gone?", expected: ["30 days"], tags: ["privacy"] },
  { id: "2fa-lost", input: "I lost my phone with the 2FA app", expected: ["backup code"], tags: ["account"] },
  { id: "offline", input: "Does the app work offline?", expected: ["offline", "sync"], tags: ["product"] },
];

const POLICY = `Policy: annual plans can be refunded within 14 days of purchase; monthly plans are not refunded.
Export: Settings > Export, as Markdown or PDF. Deleted accounts are erased after 30 days.
Lost 2FA device: sign in with one of your backup codes. The app works offline and syncs when back online.`;

const PROMPTS = {
  v1: "You are a friendly support agent. Answer the customer in one or two sentences.",
  v2: `You are a support agent. Answer in one or two sentences using only this policy, quoting exact numbers and menu names:\n${POLICY}`,
};

/** Offline stand-ins so the demo works without a key: v1 is vague, v2 grounded. */
const FAKE: Record<keyof typeof PROMPTS, Record<string, string>> = {
  v1: {
    "refund-window": "Yes, we can usually help with refunds — just contact support!",
    "refund-late": "Please reach out to support and we'll see what we can do.",
    export: "You can export your notes from Settings > Export.",
    delete: "Your data is deleted shortly after you close your account.",
    "2fa-lost": "No worries, contact support to reset your 2FA.",
    offline: "Yes! The app works offline and will sync later.",
  },
  v2: {
    "refund-window": "Yes — annual plans can be refunded within 14 days of purchase, so you're still eligible for a refund.",
    "refund-late": "Annual plans are refundable only within 14 days of purchase, so after two months it's no longer possible.",
    export: "Go to Settings > Export and choose Markdown or PDF.",
    delete: "Deleted accounts are fully erased after 30 days.",
    "2fa-lost": "Sign in with one of your backup codes, then set up 2FA again on your new phone.",
    offline: "Yes, it works offline and will sync once you're back online.",
  },
};

export function EvalsDemo() {
  const { key } = useOpenRouterKey();
  const [live, setLive] = useState(false);
  const [reports, setReports] = useState<{ v1?: Report; v2?: Report }>({});
  const [outputs, setOutputs] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  const task = (version: keyof typeof PROMPTS) => async (input: string, c: Case) => {
    if (!live) {
      await new Promise((r) => setTimeout(r, 60 + Math.random() * 120));
      return FAKE[version][c.id]!;
    }
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "X-Title": "LLM toolkit playground" },
      body: JSON.stringify({
        model: "openrouter/free",
        max_tokens: 200,
        temperature: 0,
        messages: [
          { role: "system", content: PROMPTS[version] },
          { role: "user", content: input },
        ],
      }),
    });
    if (!res.ok) throw new Error(`OpenRouter ${res.status}`);
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const out = data.choices?.[0]?.message?.content ?? "";
    setOutputs((o) => ({ ...o, [`${version}:${c.id}`]: out }));
    return out;
  };

  const run = async () => {
    setRunning(true);
    setError("");
    setReports({});
    setOutputs({});
    try {
      const v1 = await runEval(CASES, task("v1"), includesAll, { concurrency: live ? 2 : 4 });
      setReports({ v1 });
      const v2 = await runEval(CASES, task("v2"), includesAll, { concurrency: live ? 2 : 4 });
      setReports({ v1, v2 });
    } catch (e) {
      setError((e as Error).message);
    }
    setRunning(false);
  };

  const cmp = reports.v1 && reports.v2 ? compare(reports.v1, reports.v2) : undefined;
  return (
    <div>
      <p className="muted">
        Two system prompts for a support bot, graded on {CASES.length} cases with <code>includesAll</code> (the reply must mention the facts that
        matter). <code>compare()</code> shows exactly which cases a change fixed or broke — the check you run before shipping a prompt.
      </p>
      <div className="row">
        <div className="segmented">
          <button className={!live ? "on" : ""} onClick={() => setLive(false)}>
            Recorded outputs
          </button>
          <button className={live ? "on" : ""} disabled={!key} onClick={() => setLive(true)}>
            Live free model{!key && " — add a key"}
          </button>
        </div>
        <button className="primary inline" disabled={running} onClick={run}>
          {running ? "Running…" : "Run eval: v1 vs v2"}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="two">
        {(["v1", "v2"] as const).map((v) => (
          <div key={v}>
            <h3>
              Prompt {v} {reports[v] && <span className={`pill ${reports[v].passRate > 0.8 ? "ok" : "med"}`}>{Math.round(reports[v].passRate * 100)}% pass</span>}
            </h3>
            <pre className="code small-code">{PROMPTS[v]}</pre>
            {reports[v] && (
              <ul className="list">
                {reports[v].results.map((r) => (
                  <li key={r.id}>
                    {r.pass ? <span className="pill ok">pass</span> : <span className="pill high">fail</span>} <code>{r.id}</code>{" "}
                    <span className="muted small">{r.error ?? r.reason}</span>
                    <div className="quote">{outputs[`${v}:${r.id}`] ?? FAKE[v][r.id]}</div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
      {reports.v2 && cmp && (
        <>
          <h3>formatReport(v2, compare(v1, v2))</h3>
          <pre className="code">{formatReport(reports.v2, cmp)}</pre>
        </>
      )}
    </div>
  );
}
