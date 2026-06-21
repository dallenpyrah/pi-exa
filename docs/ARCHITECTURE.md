# Architecture

pi-exa is a native Pi extension that turns Exa's web platform into six LLM-callable tools. It is
built as one deep Effect service behind a narrow interface, following the same shape as the
`semantic-search` extension.

## Layers

```
NodeServices ──▶ AppConfig ──▶ Exa ──▶ ManagedRuntime (per Pi session)
   (fs, path)     (key +        (HTTP client +        run inside tool.execute
                   settings)     6 methods)            with the call's AbortSignal
```

- `AppConfig` (`src/config/AppConfig.ts`) resolves `EXA_API_KEY` and `Settings` from defaults, the
  global `pi-exa.json`, a trusted project `pi-exa.json`, `pi-exa.env`, and environment overrides. It
  exposes `missingRequired` so the extension can disable cleanly before building the runtime.
- `Exa` (`src/client/Exa.ts`) is the only deep module. It builds one `effect/unstable/http`
  `HttpClient` (base URL, `x-api-key`, accept-JSON, status filter, per-request timeout, transient
  retry) and exposes `search`, `getContents`, `findSimilar`, `answer`, `agent`, and `research`.
- `runtime/layers.ts` composes `Exa` over `AppConfig` over `NodeServices` into `appLayer`, and a
  `configLayer` used only to probe for the key.

## Request lifecycle

1. Pi calls a tool's `execute(id, params, signal)` in `src/pi/extension.ts`.
2. The extension validates required params, then runs a small Effect program on the session's
   `ManagedRuntime`, passing the `AbortSignal` through to `runPromise`.
3. The program reads `maxOutputBytes`, calls the matching `Exa` method, and renders the response with
   a pure formatter from `src/format/format.ts`.
4. Any typed failure (`ConfigError`, `ExaError`, `ExaTimeoutError`) is caught and returned as a clean
   text result instead of throwing, so the agent always gets a usable message.

## Synchronous-from-the-agent async runs

`agent` and `research` are asynchronous Exa APIs: create returns a queued/running run, and the result
arrives later. Both methods create the run and then poll the matching `GET` endpoint on a fixed
interval until the status is terminal (`completed` / `failed` / `cancelled` for agent;
`completed` / `canceled` / `failed` for research), bounded by a poll deadline that fails with
`ExaTimeoutError`. The polling sleeps are interruptible, so a cancelled tool call stops promptly.

## Decoding

Responses are decoded with permissive `effect/Schema` classes (`src/client/schema.ts`) that declare
only the fields the formatters read; excess fields are ignored, so additive Exa API changes do not
break decoding. Dynamic payloads (`output.structured`, `output.parsed`) are kept as `Schema.Unknown`
and rendered as JSON.

## Boundaries

- `domain/errors.ts` — three tagged errors, the only failure types callers see.
- `client/` — everything that talks to Exa (the HTTP client, request bodies, response schemas).
- `format/` — pure rendering, no I/O, unit-tested.
- `pi/` — the Pi adapter: TypeBox parameter schemas, tool metadata, and the runtime lifecycle.
