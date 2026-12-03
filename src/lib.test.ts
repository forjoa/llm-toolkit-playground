import { trim } from "convo-trim";
import { sse } from "stream-lines";
import { describe, expect, it } from "vitest";
import { agentConversation, burstyChunks, fakeProvider, rng, sseStream, validateHistory } from "./lib.ts";

describe("agentConversation + validateHistory", () => {
  it("builds a valid history", () => {
    expect(validateHistory(agentConversation(9))).toBeNull();
  });

  it("naive slicing breaks the history, convo-trim never does", () => {
    const h = agentConversation(9);
    const broken = [-5, -6, -7, -8].map((n) => validateHistory(h.slice(n))).filter(Boolean);
    expect(broken.length).toBeGreaterThan(0);
    for (const budget of [200, 400, 800, 1600, 3200]) {
      expect(validateHistory(trim(h, { budget, keepFirst: 1 }).messages)).toBeNull();
    }
  });

  it("detects orphaned tool results and doubled roles", () => {
    const h = agentConversation(2);
    expect(validateHistory(h.slice(2))).toMatch(/start with a user|no matching tool_use/);
    expect(validateHistory([h[0]!, h[0]!])).toMatch(/in a row/);
  });
});

describe("streaming simulation", () => {
  it("chunks reassemble to the original text", () => {
    const text = "Hello **world**, this is a streamed answer. ".repeat(5);
    expect(burstyChunks(text, 3).map((c) => c.text).join("")).toBe(text);
  });

  it("split SSE frames are parsed back intact by stream-lines", async () => {
    const text = "Frames split across reads must still parse.";
    const chunks = burstyChunks(text, 4).map((c) => ({ ...c, delayMs: 0 }));
    let out = "";
    for await (const e of sse(sseStream(chunks, 5))) {
      if (e.data === "[DONE]") break;
      out += (JSON.parse(e.data) as { delta: string }).delta;
    }
    expect(out).toBe(text);
  });
});

describe("fakeProvider", () => {
  it("is deterministic for a seed and fails with a status", async () => {
    const call = fakeProvider({ name: "a", failRate: 1, latencyMs: 0, status: 429, random: rng(1) });
    await expect(call(new AbortController().signal)).rejects.toMatchObject({ status: 429 });
    const ok = fakeProvider({ name: "b", failRate: 0, latencyMs: 0, random: rng(1) });
    await expect(ok(new AbortController().signal)).resolves.toBe("b answered");
  });
});
