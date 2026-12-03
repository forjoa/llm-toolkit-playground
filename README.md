# LLM toolkit playground

[![CI](https://github.com/forjoa/llm-toolkit-playground/actions/workflows/ci.yml/badge.svg)](https://github.com/forjoa/llm-toolkit-playground/actions/workflows/ci.yml)

**Live: [llm-toolkit-playground.vercel.app](https://llm-toolkit-playground.vercel.app)**

Interactive demos of small, tested TypeScript libraries for the unglamorous parts of shipping LLM features.
Everything runs in the browser; an optional free [OpenRouter](https://openrouter.ai/keys) key (kept in
localStorage, sent only to OpenRouter) switches the streaming and eval demos to live free models.

![convo-trim demo: naive slicing produces a history the API rejects, trim() keeps it valid](docs/trim.png)

| Demo | Library | What you can try |
|---|---|---|
| Prompt-injection guard | [prompt-guard](https://github.com/forjoa/prompt-guard) | Paste a poisoned page or email, see which rules fire and what the model receives |
| Reliable JSON | [llm-json](https://github.com/forjoa/llm-json) | Fenced, commented, Python-literal and truncated outputs → extracted, repaired, Zod-validated |
| Context trimming | [convo-trim](https://github.com/forjoa/convo-trim) | Drag a token budget: naive `slice()` produces histories the API rejects, `trim()` never does |
| Smooth streaming | [stream-lines](https://github.com/forjoa/stream-lines) + [use-streaming-text](https://github.com/forjoa/use-streaming-text) | Bursty SSE (frames split across reads) vs steady paced reveal |
| Resilience | [llm-resilience](https://github.com/forjoa/llm-resilience) | Set failure rates for two providers; watch retries, fallbacks and circuit breakers |
| Agent tools | [agent-tools](https://github.com/forjoa/agent-tools) | Invalid input, unknown tools, exceptions and timeouts all become `tool_result`s |
| Prompt evals | [llm-eval-kit](https://github.com/forjoa/llm-eval-kit) | Two system prompts graded on the same cases, with a regression diff |
| Offline queue | [rn-offline-queue](https://github.com/forjoa/rn-offline-queue) | Go offline, queue jobs, reload, go online: persisted FIFO with backoff and dead letters |

<p>
  <img src="docs/guard.png" width="49%" alt="prompt-guard demo" />
  <img src="docs/json.png" width="49%" alt="llm-json demo" />
</p>

The libraries are installed straight from GitHub (`npm i github:forjoa/<name>`) and ship TypeScript sources.

## Develop

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # simulation helpers: history validity, SSE split frames, fake providers
npm run e2e     # Playwright: every demo in a real browser (after npm run build)
npm run build
```

`src/lib.ts` holds the deterministic simulations (seeded PRNG, agent transcripts, bursty SSE, flaky
providers) so the demos are reproducible and unit-tested; `src/demos/` has one component per library.

## License

MIT
