import type { ExtensionAPI } from "@earendil-works/pi-coding-agent"
import { Effect, ManagedRuntime } from "effect"
import { Type } from "typebox"
import { basename } from "node:path"
import { AppConfig } from "../config/AppConfig.ts"
import { Exa } from "../client/Exa.ts"
import { appLayer, type AppError, type AppServices, configLayer } from "../runtime/layers.ts"
import type { PiExaError } from "../domain/errors.ts"
import type {
  AgentParams,
  AnswerParams,
  ContentsParams,
  DeepSearchParams,
  FindSimilarParams,
  ResearchParams,
  SearchParams
} from "../client/schema.ts"
import {
  formatAgent,
  formatAnswer,
  formatContents,
  formatDeepSearch,
  formatFindSimilar,
  formatResearch,
  formatSearch
} from "../format/format.ts"
import {
  exaAgentTool,
  exaAnswerTool,
  exaCodeContextTool,
  exaCompanyResearchTool,
  exaDeepSearchTool,
  exaFindSimilarTool,
  exaGetContentsTool,
  exaPeopleSearchTool,
  exaResearchTool,
  exaSearchTool
} from "./tools.ts"

interface CodeContextParams {
  readonly query: string
  readonly numResults?: number
}

interface CompanyResearchParams {
  readonly companyName: string
  readonly numResults?: number
}

interface PeopleSearchParams {
  readonly query: string
  readonly numResults?: number
}

interface ToolResult {
  content: Array<{ type: "text"; text: string }>
  details: Record<string, unknown>
}

type AppRuntime = ManagedRuntime.ManagedRuntime<AppServices, AppError>

interface RuntimeState {
  readonly enabled: boolean
  readonly projectName: string
  readonly disabledReason: string
}

const textResult = (text: string, details: Record<string, unknown>): ToolResult => ({
  content: [{ type: "text", text }],
  details
})

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

const literal = (values: ReadonlyArray<string>, description: string) =>
  Type.Union(
    values.map((value) => Type.Literal(value)),
    { description }
  )

const contentSchema = Type.Optional(
  Type.Object(
    {
      text: Type.Optional(Type.Boolean({ description: "Include cleaned full page text (default true)" })),
      textMaxCharacters: Type.Optional(Type.Number({ description: "Max characters of text per result" })),
      highlights: Type.Optional(Type.Boolean({ description: "Include the most relevant highlighted snippets" })),
      summary: Type.Optional(Type.Boolean({ description: "Include an LLM summary of each result" })),
      summaryQuery: Type.Optional(Type.String({ description: "Focus each summary on this question" })),
      livecrawl: Type.Optional(
        literal(["never", "fallback", "always", "preferred", "auto"], "When to fetch fresh vs cached content")
      ),
      subpages: Type.Optional(Type.Number({ description: "Number of linked subpages to also fetch per result" }))
    },
    { description: "What page content to retrieve for each result" }
  )
)

const searchParameters = Type.Object({
  query: Type.String({ description: "Natural-language description of the ideal page (not keywords)" }),
  numResults: Type.Optional(Type.Number({ minimum: 1, maximum: 100, description: "Results to return (default 8)" })),
  type: Type.Optional(literal(["auto", "fast", "keyword", "neural", "hybrid"], "Retrieval mode ('auto' recommended)")),
  category: Type.Optional(
    literal(
      ["company", "research paper", "news", "pdf", "github", "personal site", "people", "financial report"],
      "Focus results on a category (e.g. people, company)"
    )
  ),
  includeDomains: Type.Optional(Type.Array(Type.String(), { description: "Only return results from these domains" })),
  excludeDomains: Type.Optional(Type.Array(Type.String(), { description: "Never return results from these domains" })),
  startPublishedDate: Type.Optional(Type.String({ description: "Only results published on/after this YYYY-MM-DD" })),
  endPublishedDate: Type.Optional(Type.String({ description: "Only results published on/before this YYYY-MM-DD" })),
  includeText: Type.Optional(Type.Array(Type.String(), { description: "Phrase that must appear in the page (max 1, ≤5 words)" })),
  excludeText: Type.Optional(Type.Array(Type.String(), { description: "Phrase that must NOT appear in the page (max 1, ≤5 words)" })),
  content: contentSchema
})

const deepSearchParameters = Type.Object({
  query: Type.String({ description: "The objective — make it atomic (one specific thing to find)" }),
  additionalQueries: Type.Optional(
    Type.Array(Type.String(), { maxItems: 5, description: "Up to 5 keyword queries to skip auto query expansion" })
  ),
  type: Type.Optional(literal(["deep", "deep-reasoning"], "'deep' (fast) or 'deep-reasoning' (thorough)")),
  numResults: Type.Optional(Type.Number({ minimum: 1, maximum: 100, description: "Results to return (default 8)" })),
  systemPrompt: Type.Optional(Type.String({ description: "How the deep-search agent should process and format results" })),
  outputSchema: Type.Optional(Type.Any({ description: "JSON Schema; when set, returns structured JSON instead of prose" })),
  highlightMaxCharacters: Type.Optional(Type.Number({ description: "Max characters of highlights per result (default 4000)" }))
})

const answerParameters = Type.Object({
  query: Type.String({ description: "The question to answer" }),
  text: Type.Optional(Type.Boolean({ description: "Also include full source text behind the answer" }))
})

const codeContextParameters = Type.Object({
  query: Type.String({ description: "What to find — e.g. 'React useState hook examples', 'Express middleware'" }),
  numResults: Type.Optional(Type.Number({ minimum: 1, maximum: 100, description: "Results to return (default 8)" }))
})

const companyResearchParameters = Type.Object({
  companyName: Type.String({ description: "Name of the company to research" }),
  numResults: Type.Optional(Type.Number({ minimum: 1, maximum: 100, description: "Results to return (default 5)" }))
})

const peopleSearchParameters = Type.Object({
  query: Type.String({ description: "Who to find — name, role, or description of the person" }),
  numResults: Type.Optional(Type.Number({ minimum: 1, maximum: 100, description: "Results to return (default 5)" }))
})

const contentsParameters = Type.Object({
  urls: Type.Array(Type.String(), { minItems: 1, description: "URLs to fetch clean content for" }),
  content: contentSchema
})

const findSimilarParameters = Type.Object({
  url: Type.String({ description: "Find pages similar to this URL" }),
  numResults: Type.Optional(Type.Number({ minimum: 1, maximum: 100, description: "Results to return (default 8)" })),
  excludeSourceDomain: Type.Optional(Type.Boolean({ description: "Exclude pages from the source URL's domain" })),
  includeDomains: Type.Optional(Type.Array(Type.String())),
  excludeDomains: Type.Optional(Type.Array(Type.String())),
  content: contentSchema
})

const agentParameters = Type.Object({
  query: Type.String({ description: "The research task in natural language" }),
  instructions: Type.Optional(Type.String({ description: "System prompt to steer sources, style, or constraints" })),
  effort: Type.Optional(
    literal(["minimal", "low", "medium", "high", "xhigh", "auto"], "Cost/quality tradeoff (default auto)")
  ),
  outputSchema: Type.Optional(Type.Any({ description: "JSON Schema; when set the agent returns matching structured JSON" })),
  data: Type.Optional(Type.Array(Type.Any(), { description: "Rows (objects) to enrich — the agent fills fields per row" })),
  previousRunId: Type.Optional(Type.String({ description: "Continue or refine a prior agent run" }))
})

const researchParameters = Type.Object({
  instructions: Type.String({ description: "The research brief / question" }),
  model: Type.Optional(
    literal(["exa-research-fast", "exa-research", "exa-research-pro"], "Depth/speed (default exa-research-fast)")
  ),
  outputSchema: Type.Optional(Type.Any({ description: "JSON Schema for a structured report" }))
})

export default function exaExtension(pi: ExtensionAPI) {
  let runtime: AppRuntime | undefined
  let state: RuntimeState = {
    enabled: false,
    projectName: "",
    disabledReason: "exa tools not started"
  }

  const stop = async () => {
    const current = runtime
    runtime = undefined
    if (current) await current.dispose().catch(() => {})
  }

  const start = async (cwd: string, trusted: boolean) => {
    await stop()
    const probe = await Effect.runPromise(
      Effect.gen(function* () {
        const config = yield* AppConfig
        return { missing: config.missingRequired }
      }).pipe(Effect.provide(configLayer({ root: cwd, trusted })))
    ).catch(() => ({ missing: ["EXA_API_KEY"] }))

    if (probe.missing.length > 0) {
      state = {
        enabled: false,
        projectName: basename(cwd),
        disabledReason: `exa tools disabled; set ${probe.missing.join(", ")} (env or ~/.pi/agent/pi-exa.env)`
      }
      return
    }

    runtime = ManagedRuntime.make(appLayer({ root: cwd, trusted }))
    state = { enabled: true, projectName: basename(cwd), disabledReason: "" }
  }

  const runProgram = async (
    tool: string,
    program: Effect.Effect<ToolResult, never, AppServices>,
    signal: AbortSignal | undefined
  ): Promise<ToolResult> => {
    const rt = runtime
    if (!rt || !state.enabled) return textResult(state.disabledReason, { enabled: false })
    try {
      return await rt.runPromise(program, signal ? { signal } : undefined)
    } catch (error) {
      return textResult(`${tool} failed: ${messageOf(error)}`, { enabled: true, error: messageOf(error) })
    }
  }

  const program = <A>(
    call: (exa: typeof Exa.Service) => Effect.Effect<A, PiExaError>,
    render: (value: A, maxBytes: number) => ToolResult
  ): Effect.Effect<ToolResult, never, AppServices> =>
    Effect.gen(function* () {
      const config = yield* AppConfig
      const exa = yield* Exa
      const value = yield* call(exa)
      return render(value, config.settings.maxOutputBytes)
    }).pipe(
      Effect.catch((error) =>
        Effect.succeed(
          textResult(`exa request failed: ${error.message}`, { enabled: true, error: error._tag })
        )
      )
    )

  const trimmed = (value: string | undefined): string | undefined => {
    const t = value?.trim()
    return t ? t : undefined
  }

  pi.on("session_start", async (_event, ctx) => {
    await start(ctx.cwd, ctx.isProjectTrusted())
    if (!ctx.hasUI) return
    if (state.enabled) {
      ctx.ui.notify("exa tools ready (10 tools: agent, search, deep-search, answer, contents, find-similar, code, company, people, research)", "info")
    } else {
      ctx.ui.notify(state.disabledReason, "warning")
    }
  })

  pi.on("session_shutdown", async () => {
    await stop()
  })

  pi.registerTool({
    ...exaSearchTool,
    parameters: searchParameters,
    execute: (_id: string, params: SearchParams, signal?: AbortSignal) => {
      const query = trimmed(params.query)
      if (!query) return Promise.resolve(textResult("query is required", { error: "missing query" }))
      return runProgram(
        "exa_search",
        program(
          (exa) => exa.search({ ...params, query }),
          (res, maxBytes) =>
            textResult(formatSearch(res, maxBytes), {
              tool: "exa_search",
              results: res.results?.length ?? 0,
              resolvedSearchType: res.resolvedSearchType,
              costDollars: res.costDollars?.total
            })
        ),
        signal
      )
    }
  })

  pi.registerTool({
    ...exaAnswerTool,
    parameters: answerParameters,
    execute: (_id: string, params: AnswerParams, signal?: AbortSignal) => {
      const query = trimmed(params.query)
      if (!query) return Promise.resolve(textResult("query is required", { error: "missing query" }))
      return runProgram(
        "exa_answer",
        program(
          (exa) => exa.answer({ query, text: params.text }),
          (res, maxBytes) =>
            textResult(formatAnswer(res, maxBytes), {
              tool: "exa_answer",
              citations: res.citations?.length ?? 0,
              costDollars: res.costDollars?.total
            })
        ),
        signal
      )
    }
  })

  pi.registerTool({
    ...exaGetContentsTool,
    parameters: contentsParameters,
    execute: (_id: string, params: ContentsParams, signal?: AbortSignal) => {
      const urls = (params.urls ?? []).map((u) => u.trim()).filter(Boolean)
      if (urls.length === 0) return Promise.resolve(textResult("urls is required", { error: "missing urls" }))
      return runProgram(
        "exa_get_contents",
        program(
          (exa) => exa.getContents({ urls, content: params.content }),
          (res, maxBytes) =>
            textResult(formatContents(res, maxBytes), {
              tool: "exa_get_contents",
              results: res.results?.length ?? 0,
              costDollars: res.costDollars?.total
            })
        ),
        signal
      )
    }
  })

  pi.registerTool({
    ...exaFindSimilarTool,
    parameters: findSimilarParameters,
    execute: (_id: string, params: FindSimilarParams, signal?: AbortSignal) => {
      const url = trimmed(params.url)
      if (!url) return Promise.resolve(textResult("url is required", { error: "missing url" }))
      return runProgram(
        "exa_find_similar",
        program(
          (exa) => exa.findSimilar({ ...params, url }),
          (res, maxBytes) =>
            textResult(formatFindSimilar(res, maxBytes), {
              tool: "exa_find_similar",
              results: res.results?.length ?? 0,
              costDollars: res.costDollars?.total
            })
        ),
        signal
      )
    }
  })

  pi.registerTool({
    ...exaDeepSearchTool,
    parameters: deepSearchParameters,
    execute: (_id: string, params: DeepSearchParams, signal?: AbortSignal) => {
      const query = trimmed(params.query)
      if (!query) return Promise.resolve(textResult("query is required", { error: "missing query" }))
      return runProgram(
        "exa_deep_search",
        program(
          (exa) => exa.deepSearch({ ...params, query }),
          (res, maxBytes) =>
            textResult(formatDeepSearch(res, maxBytes), {
              tool: "exa_deep_search",
              results: res.results?.length ?? 0,
              costDollars: res.costDollars?.total
            })
        ),
        signal
      )
    }
  })

  pi.registerTool({
    ...exaCodeContextTool,
    parameters: codeContextParameters,
    execute: (_id: string, params: CodeContextParams, signal?: AbortSignal) => {
      const query = trimmed(params.query)
      if (!query) return Promise.resolve(textResult("query is required", { error: "missing query" }))
      return runProgram(
        "exa_code_context",
        program(
          (exa) =>
            exa.search({
              query,
              type: "fast",
              numResults: params.numResults,
              content: { highlights: true, textMaxCharacters: 300 }
            }),
          (res, maxBytes) =>
            textResult(formatSearch(res, maxBytes), {
              tool: "exa_code_context",
              results: res.results?.length ?? 0,
              costDollars: res.costDollars?.total
            })
        ),
        signal
      )
    }
  })

  pi.registerTool({
    ...exaCompanyResearchTool,
    parameters: companyResearchParameters,
    execute: (_id: string, params: CompanyResearchParams, signal?: AbortSignal) => {
      const companyName = trimmed(params.companyName)
      if (!companyName) {
        return Promise.resolve(textResult("companyName is required", { error: "missing companyName" }))
      }
      return runProgram(
        "exa_company_research",
        program(
          (exa) =>
            exa.search({
              query: companyName,
              category: "company",
              numResults: params.numResults ?? 5,
              content: { text: true, summary: true }
            }),
          (res, maxBytes) =>
            textResult(formatSearch(res, maxBytes), {
              tool: "exa_company_research",
              results: res.results?.length ?? 0,
              costDollars: res.costDollars?.total
            })
        ),
        signal
      )
    }
  })

  pi.registerTool({
    ...exaPeopleSearchTool,
    parameters: peopleSearchParameters,
    execute: (_id: string, params: PeopleSearchParams, signal?: AbortSignal) => {
      const query = trimmed(params.query)
      if (!query) return Promise.resolve(textResult("query is required", { error: "missing query" }))
      return runProgram(
        "exa_people_search",
        program(
          (exa) =>
            exa.search({
              query,
              category: "people",
              numResults: params.numResults ?? 5,
              content: { text: true, highlights: true }
            }),
          (res, maxBytes) =>
            textResult(formatSearch(res, maxBytes), {
              tool: "exa_people_search",
              results: res.results?.length ?? 0,
              costDollars: res.costDollars?.total
            })
        ),
        signal
      )
    }
  })

  pi.registerTool({
    ...exaAgentTool,
    parameters: agentParameters,
    execute: (_id: string, params: AgentParams, signal?: AbortSignal) => {
      const query = trimmed(params.query)
      if (!query) return Promise.resolve(textResult("query is required", { error: "missing query" }))
      return runProgram(
        "exa_agent",
        program(
          (exa) =>
            exa.agent({
              query,
              instructions: trimmed(params.instructions),
              effort: params.effort,
              outputSchema: params.outputSchema,
              data: params.data,
              previousRunId: trimmed(params.previousRunId)
            }),
          (run, maxBytes) =>
            textResult(formatAgent(run, maxBytes), {
              tool: "exa_agent",
              runId: run.id,
              status: run.status,
              stopReason: run.stopReason,
              costDollars: run.costDollars?.total
            })
        ),
        signal
      )
    }
  })

  pi.registerTool({
    ...exaResearchTool,
    parameters: researchParameters,
    execute: (_id: string, params: ResearchParams, signal?: AbortSignal) => {
      const instructions = trimmed(params.instructions)
      if (!instructions) {
        return Promise.resolve(textResult("instructions is required", { error: "missing instructions" }))
      }
      return runProgram(
        "exa_research",
        program(
          (exa) => exa.research({ instructions, model: params.model, outputSchema: params.outputSchema }),
          (task, maxBytes) =>
            textResult(formatResearch(task, maxBytes), {
              tool: "exa_research",
              researchId: task.researchId ?? task.id,
              status: task.status,
              model: task.model,
              costDollars: task.costDollars?.total
            })
        ),
        signal
      )
    }
  })
}
