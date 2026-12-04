import { extractJson, parseLlmJson, repairJson } from "llm-json";
import { useState } from "react";
import { z } from "zod";

const SAMPLES: Record<string, string> = {
  "Prose + code fence": 'Sure! Here is the extracted contact:\n\n```json\n{"name": "Ana Ruiz", "email": "ana@example.com", "tags": ["lead", "spain"]}\n```\n\nLet me know if you need anything else.',
  "Trailing commas & comments": `{
  // extracted by the model
  "name": "Luis Gómez",
  "email": "luis@example.com",
  "tags": ["customer",],
}`,
  "Python literals, single quotes": "{'name': 'Marta', 'email': 'marta@example.com', 'tags': ['vip'], 'active': True, 'manager': None}",
  "Truncated (max_tokens)": '{"name": "Pablo", "email": "pablo@example.com", "tags": ["trial", "mob',
  "Wrong shape": '{"name": "Eva", "mail": "eva@example.com", "tags": "lead"}',
};

const Contact = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  tags: z.array(z.string()),
});

export function JsonDemo() {
  const [text, setText] = useState(SAMPLES["Prose + code fence"]!);
  const extracted = extractJson(text);
  let repaired = "";
  try {
    repaired = repairJson(extracted ?? text);
  } catch (e) {
    repaired = String(e);
  }
  const naive = (() => {
    try {
      JSON.parse(text);
      return "ok";
    } catch (e) {
      return (e as Error).message;
    }
  })();
  const result = parseLlmJson(text, Contact);
  return (
    <div className="two">
      <div>
        <div className="chips">
          {Object.keys(SAMPLES).map((k) => (
            <button key={k} className={`chip ${SAMPLES[k] === text ? "on" : ""}`} onClick={() => setText(SAMPLES[k]!)}>
              {k}
            </button>
          ))}
        </div>
        <label className="label" htmlFor="json-raw">Raw model output</label>
        <textarea id="json-raw" className="area mono" rows={11} value={text} onChange={(e) => setText(e.target.value)} />
        <p className="small">
          <code>JSON.parse</code>: {naive === "ok" ? <span className="pill ok">ok</span> : <span className="pill high">{naive}</span>}
        </p>
      </div>
      <div>
        <ol className="steps">
          <li>
            <strong>extractJson</strong> <span className="muted small">— find the first complete object, closing it if truncated</span>
            <pre className="code">{extracted ?? "(nothing found)"}</pre>
          </li>
          <li>
            <strong>repairJson</strong> <span className="muted small">— comments, trailing commas, quotes, Python literals</span>
            <pre className="code">{repaired}</pre>
          </li>
          <li>
            <strong>parseLlmJson(text, ContactSchema)</strong> <span className="muted small">— validate with Zod</span>
            {result.ok ? (
              <pre className="code ok">{JSON.stringify(result.value, null, 2)}</pre>
            ) : (
              <pre className="code blocked">{result.error}</pre>
            )}
          </li>
        </ol>
        <p className="muted small">
          When validation fails, <code>generateJson()</code> sends the error back to the model and asks for a corrected answer — one retry
          usually fixes it.
        </p>
      </div>
    </div>
  );
}
