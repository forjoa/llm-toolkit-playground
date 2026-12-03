import { OfflineQueue, PermanentError, type Job, type Storage } from "rn-offline-queue";
import { useEffect, useMemo, useRef, useState } from "react";

/** localStorage adapter: same interface as AsyncStorage in React Native. */
const webStorage: Storage = {
  getItem: async (k) => localStorage.getItem(k),
  setItem: async (k, v) => localStorage.setItem(k, v),
};

export function QueueDemo() {
  const [online, setOnline] = useState(false);
  const [jobs, setJobs] = useState<readonly Job[]>([]);
  const [log, setLog] = useState<string[]>([]);
  const onlineRef = useRef(online);
  onlineRef.current = online;
  const add = (s: string) => setLog((l) => [`${new Date().toLocaleTimeString()}  ${s}`, ...l].slice(0, 30));

  const queue = useMemo(
    () =>
      new OfflineQueue({
        storage: webStorage,
        key: "playground-queue:v1",
        baseDelayMs: 1500,
        maxAttempts: 4,
        onChange: (j) => setJobs([...j]),
        onDeadLetter: (j) => add(`☠ ${j.type} moved to dead letters after ${j.attempts} attempts: ${j.lastError}`),
        handlers: {
          send_message: async (p: { text: string }) => {
            if (!onlineRef.current) throw new Error("Network request failed");
            add(`✓ sent “${p.text}”`);
          },
          upload_photo: async (p: { name: string }) => {
            if (!onlineRef.current) throw new Error("Network request failed");
            if (p.name.endsWith(".heic")) throw new PermanentError("Unsupported format (won't retry)");
            add(`✓ uploaded ${p.name}`);
          },
        },
      }),
    [],
  );

  useEffect(() => {
    void queue.pending().then((j) => setJobs([...j]));
    const t = setInterval(() => void queue.flush(), 1000);
    return () => clearInterval(t);
  }, [queue]);

  useEffect(() => {
    add(online ? "📶 back online — flushing" : "✈ offline");
    if (online) void queue.flush();
  }, [online, queue]);

  let n = jobs.length;
  return (
    <div className="two">
      <div>
        <div className="row">
          <button className={`toggle ${online ? "on" : ""}`} onClick={() => setOnline((o) => !o)}>
            {online ? "📶 Online" : "✈ Offline"}
          </button>
          <span className="muted small">Toggle the network. Jobs persist in localStorage — reload the page while offline and they're still here.</span>
        </div>
        <div className="row">
          <button className="chip" onClick={() => void queue.enqueue("send_message", { text: `Hello #${++n}` }).then(() => add("+ queued send_message"))}>
            + send_message
          </button>
          <button className="chip" onClick={() => void queue.enqueue("upload_photo", { name: `IMG_${1000 + ++n}.jpg` }).then(() => add("+ queued upload_photo"))}>
            + upload_photo
          </button>
          <button className="chip" onClick={() => void queue.enqueue("upload_photo", { name: `IMG_${1000 + ++n}.heic` }).then(() => add("+ queued .heic (will fail permanently)"))}>
            + upload .heic
          </button>
        </div>
        <h3>Pending ({jobs.length})</h3>
        <ul className="list">
          {jobs.map((j) => (
            <li key={j.id}>
              <code>{j.type}</code> <span className="muted small">{JSON.stringify(j.payload)}</span>
              <div className="small">
                attempts {j.attempts}
                {j.notBefore > Date.now() && ` · next try in ${Math.ceil((j.notBefore - Date.now()) / 1000)} s`}
                {j.lastError && <span className="error"> · {j.lastError}</span>}
              </div>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3>Log</h3>
        <pre className="code log">{log.join("\n") || "…"}</pre>
        <p className="muted small">
          FIFO, exponential backoff with jitter, a single flush at a time, permanent errors skip retries, and jobs are on disk before{" "}
          <code>enqueue()</code> resolves. Built for React Native (AsyncStorage + NetInfo), shown here with localStorage.
        </p>
      </div>
    </div>
  );
}
