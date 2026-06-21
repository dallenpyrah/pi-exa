<div align="center">

# pi-exa

**Effect-native Exa web research for the Pi coding agent — the Exa Agent plus search, contents, find-similar, answer, and deep research behind one HTTP client.**

</div>

A native [Pi](https://pi.dev) extension (not an MCP bridge) that exposes [Exa](https://exa.ai)'s web
platform as six first-class tools. Built entirely in [Effect v4](https://effect.website): one deep
`Exa` service over `effect/unstable/http`, typed errors, and config resolved from the environment.

## Tools

| Tool | Endpoint | Use it for |
|---|---|---|
| `exa_agent` | `POST /agent/runs` (+ poll) | Frontier web-research agent: deep research, list-building, entity enrichment. `effort`, `outputSchema`, bring-your-own `data`, `previousRunId`. |
| `exa_search` | `POST /search` | Semantic live-web search + clean content in one call. `category`, domain/date filters, `includeText`/`excludeText`. |
| `exa_answer` | `POST /answer` | A single, direct, sourced answer with citations. |
| `exa_get_contents` | `POST /contents` | Clean text/highlights/summary for URLs you already have. |
| `exa_find_similar` | `POST /findSimilar` | Neural "more like this" from a URL. |
| `exa_research` | `POST /research/v1` (+ poll) | Deep async multi-source report. `model`, `outputSchema`. |

The category-specific searches from the Exa MCP server (people, company, LinkedIn, code) fold into
`exa_search`'s `category` parameter — one deep tool instead of several shallow wrappers.

## Install (as a Pi extension)

```bash
pi install /Users/you/projects/rika-labs/pi-exa
```

The extension auto-starts on `session_start` and registers all six tools. Provide one credential via
the environment or `~/.pi/agent/pi-exa.env`:

- `EXA_API_KEY` (required)

If it is missing, the tools disable themselves cleanly and tell you which key to set.

## Configuration

Resolution order (later overrides earlier): built-in defaults → global `~/.pi/agent/pi-exa.json` →
project `.pi/pi-exa.json` (trusted projects only). Environment overrides: `EXA_BASE_URL`,
`EXA_DEFAULT_EFFORT`, `EXA_RESEARCH_MODEL`.

```json
{
  "agent": { "effort": "high", "pollTimeoutMs": 900000 },
  "search": { "numResults": 10, "textMaxCharacters": 4000 },
  "research": { "model": "exa-research-pro" }
}
```

See `src/config/defaults.ts` for every setting.

## Architecture

See `docs/ARCHITECTURE.md`. One deep `Exa` service exposes `search`, `getContents`, `findSimilar`,
`answer`, `agent`, and `research`; `agent` and `research` submit a run and poll until terminal. The
service is composed into a layer and run as a `ManagedRuntime` inside Pi. Pure formatters render each
response as clamped, agent-facing text.

## Develop

```bash
bun install
bun run typecheck
bun run lint
bun test                       # pure formatter tests; *.live.test.ts hit the real API when EXA_API_KEY is set
EXA_API_KEY=… bun run smoke    # end-to-end against the live Exa API
```

## License

Apache-2.0.
