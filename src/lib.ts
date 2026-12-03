import type { Message } from "convo-trim";

/** Deterministic PRNG (mulberry32) so simulations are reproducible and testable. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A realistic agent transcript: a task, then rounds of assistant tool_use + user tool_result,
 * with an occasional plain chat turn. This is exactly the shape naive slicing breaks.
 */
export function agentConversation(rounds: number): Message[] {
  const msgs: Message[] = [{ role: "user", content: "Plan a 3-day trip to Lisbon in March under €600 and book what you can." }];
  const tools = ["search_flights", "search_hotels", "get_weather", "convert_currency"];
  for (let i = 0; i < rounds; i++) {
    const tool = tools[i % tools.length]!;
    const id = `toolu_${String(i + 1).padStart(2, "0")}`;
    msgs.push({
      role: "assistant",
      content: [
        { type: "text", text: `Step ${i + 1}: checking ${tool.replace("_", " ")}.` },
        { type: "tool_use", id, name: tool, input: { query: `lisbon march #${i + 1}` } },
      ],
    });
    msgs.push({
      role: "user",
      content: [{ type: "tool_result", tool_use_id: id, content: `${tool} result #${i + 1}: `.padEnd(140 + (i % 3) * 120, "·") }],
    });
    if (i % 3 === 2) {
      msgs.push({ role: "assistant", content: `Progress so far: ${i + 1} lookups done, budget looks fine.` });
      msgs.push({ role: "user", content: "Great, keep going — prefer morning flights." });
    }
  }
  return msgs;
}

/** Checks the invariants an API enforces on a chat history. Returns the first violation. */
export function validateHistory(msgs: Message[]): string | null {
  if (msgs[0]?.role !== "user") return "History must start with a user turn.";
  const pending = new Set<string>();
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i]!;
    if (i > 0 && msgs[i - 1]!.role === m.role) return `Two ${m.role} turns in a row at #${i}.`;
    const blocks = typeof m.content === "string" ? [] : m.content;
    for (const b of blocks) {
      if (b.type === "tool_result") {
        if (!pending.has(b.tool_use_id as string)) return `tool_result ${b.tool_use_id} has no matching tool_use (#${i}).`;
        pending.delete(b.tool_use_id as string);
      }
    }
    if (pending.size && m.role === "assistant") return `tool_use ${[...pending][0]} was never answered.`;
    for (const b of blocks) if (b.type === "tool_use") pending.add(b.id as string);
  }
  return pending.size ? `tool_use ${[...pending][0]} was never answered.` : null;
}

/** Splits text into bursty network-like chunks: long pauses, then several tokens at once. */
export function burstyChunks(text: string, seed = 1): { text: string; delayMs: number }[] {
  const r = rng(seed);
  const out: { text: string; delayMs: number }[] = [];
  let i = 0;
  while (i < text.length) {
    const size = 2 + Math.floor(r() * (r() < 0.2 ? 60 : 12));
    out.push({ text: text.slice(i, i + size), delayMs: r() < 0.15 ? 350 + r() * 500 : 20 + r() * 60 });
    i += size;
  }
  return out;
}

/** Turns chunks into an SSE byte stream, sometimes splitting a frame across reads like real TCP does. */
export function sseStream(chunks: { text: string; delayMs: number }[], seed = 2, signal?: AbortSignal): ReadableStream<Uint8Array> {
  const r = rng(seed);
  const enc = new TextEncoder();
  return new ReadableStream({
    async start(controller) {
      for (const c of chunks) {
        if (signal?.aborted) break;
        await new Promise((res) => setTimeout(res, c.delayMs));
        const frame = `data: ${JSON.stringify({ delta: c.text })}\n\n`;
        const cut = r() < 0.3 ? 1 + Math.floor(r() * (frame.length - 1)) : frame.length;
        controller.enqueue(enc.encode(frame.slice(0, cut)));
        if (cut < frame.length) controller.enqueue(enc.encode(frame.slice(cut)));
      }
      controller.enqueue(enc.encode("data: [DONE]\n\n"));
      controller.close();
    },
  });
}

export interface FakeProviderOptions {
  name: string;
  failRate: number;
  latencyMs: number;
  status?: number;
  random: () => number;
}

/** A flaky model provider: fails with `status` (429/503…) at `failRate`, else answers after `latencyMs`. */
export function fakeProvider({ name, failRate, latencyMs, status = 503, random }: FakeProviderOptions) {
  return async (signal: AbortSignal): Promise<string> => {
    await new Promise<void>((res, rej) => {
      const t = setTimeout(res, latencyMs * (0.5 + random()));
      signal.addEventListener("abort", () => {
        clearTimeout(t);
        rej(Object.assign(new Error("timeout"), { name: "TimeoutError" }));
      });
    });
    if (random() < failRate) throw Object.assign(new Error(`${name}: ${status}`), { status, headers: {} });
    return `${name} answered`;
  };
}
