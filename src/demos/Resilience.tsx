import { CircuitBreaker, withFallbacks } from "llm-resilience";
import { useRef, useState } from "react";
import { fakeProvider, rng } from "../lib.ts";

interface Row {
  n: number;
  used: string;
  ms: number;
  ok: boolean;
  events: string[];
}

export function ResilienceDemo() {
  const [primaryFail, setPrimaryFail] = useState(0.6);
  const [backupFail, setBackupFail] = useState(0.1);
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const breakers = useRef({ primary: new CircuitBreaker("primary", { threshold: 3, cooldownMs: 4000 }), backup: new CircuitBreaker("backup", { threshold: 3, cooldownMs: 4000 }) });
  const random = useRef(rng(42));
  const [, force] = useState(0);

  const once = async (n: number) => {
    const events: string[] = [];
    const t = performance.now();
    const steps = [
      { name: "primary", call: fakeProvider({ name: "primary", failRate: primaryFail, latencyMs: 120, status: 503, random: random.current }), breaker: breakers.current.primary },
      { name: "backup", call: fakeProvider({ name: "backup", failRate: backupFail, latencyMs: 200, status: 429, random: random.current }), breaker: breakers.current.backup },
    ];
    try {
      const { used } = await withFallbacks(steps, {
        attempts: 2,
        baseMs: 80,
        maxMs: 400,
        timeoutMs: 1500,
        onRetry: ({ attempt, delayMs, error }) => events.push(`retry #${attempt} in ${Math.round(delayMs)} ms (${(error as Error).message})`),
      });
      return { n, used, ms: performance.now() - t, ok: true, events };
    } catch (e) {
      events.push((e as Error).message);
      return { n, used: "—", ms: performance.now() - t, ok: false, events };
    } finally {
      force((x) => x + 1);
    }
  };

  const run = async (count: number) => {
    setRunning(true);
    for (let i = 0; i < count; i++) {
      const r = await once(rows.length + i + 1);
      setRows((prev) => [r, ...prev].slice(0, 40));
    }
    setRunning(false);
  };

  const ok = rows.filter((r) => r.ok).length;
  return (
    <div>
      <div className="row">
        <label className="label" htmlFor="primary-fail">Primary failure rate {Math.round(primaryFail * 100)}%</label>
        <input id="primary-fail" type="range" min={0} max={1} step={0.05} value={primaryFail} onChange={(e) => setPrimaryFail(Number(e.target.value))} />
        <label className="label" htmlFor="backup-fail">Backup failure rate {Math.round(backupFail * 100)}%</label>
        <input id="backup-fail" type="range" min={0} max={1} step={0.05} value={backupFail} onChange={(e) => setBackupFail(Number(e.target.value))} />
      </div>
      <div className="row">
        <button className="primary inline" disabled={running} onClick={() => run(1)}>
          Send 1 request
        </button>
        <button className="primary inline" disabled={running} onClick={() => run(10)}>
          Send 10
        </button>
        <button className="chip" onClick={() => setRows([])}>
          Clear
        </button>
        <span className="stat">
          Breakers: primary <span className={`pill ${breakers.current.primary.state === "closed" ? "ok" : breakers.current.primary.state === "open" ? "high" : "med"}`}>{breakers.current.primary.state}</span>{" "}
          backup <span className={`pill ${breakers.current.backup.state === "closed" ? "ok" : breakers.current.backup.state === "open" ? "high" : "med"}`}>{breakers.current.backup.state}</span>
        </span>
        {rows.length > 0 && (
          <span className="muted small">
            {ok}/{rows.length} succeeded ({Math.round((ok / rows.length) * 100)}%) — a single provider at these rates would succeed ~{Math.round((1 - primaryFail) * 100)}%
          </span>
        )}
      </div>
      <table className="table">
        <thead>
          <tr>
            <th>#</th>
            <th>Result</th>
            <th>Served by</th>
            <th>Time</th>
            <th>What happened</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.n}>
              <td>{r.n}</td>
              <td>{r.ok ? <span className="pill ok">ok</span> : <span className="pill high">failed</span>}</td>
              <td>{r.used}</td>
              <td>{Math.round(r.ms)} ms</td>
              <td className="small">{r.events.join(" → ") || "first try"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">
        Retries use full-jitter exponential backoff and honour Retry-After. After 3 consecutive failures a provider's circuit opens and requests go
        straight to the backup for 4 s, then one trial request decides whether to close it again.
      </p>
    </div>
  );
}
