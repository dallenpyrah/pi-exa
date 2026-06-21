import { Context, Effect, Layer, Redacted, Schedule, Schema, flow } from "effect"
import { FetchHttpClient, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/unstable/http"
import { AppConfig, requireApiKey } from "../config/AppConfig.ts"
import { ExaError, ExaTimeoutError } from "../domain/errors.ts"
import {
  AgentRun,
  type AgentParams,
  AnswerResponse,
  type AnswerParams,
  type ContentOptions,
  ContentsResponse,
  type ContentsParams,
  DeepSearchResponse,
  type DeepSearchParams,
  type FindSimilarParams,
  ResearchTask,
  type ResearchParams,
  SearchResponse,
  type SearchParams
} from "./schema.ts"

const retrySchedule = Schedule.exponential("250 millis").pipe(
  Schedule.either(Schedule.spaced("5 seconds")),
  Schedule.jittered
)

const AGENT_TERMINAL = new Set(["completed", "failed", "cancelled"])
const RESEARCH_TERMINAL = new Set(["completed", "canceled", "failed"])

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)

const errorResponse = (error: unknown): HttpClientResponse.HttpClientResponse | undefined => {
  if (typeof error !== "object" || error === null) return undefined
  const direct = (error as { response?: unknown }).response
  if (typeof direct === "object" && direct !== null && "status" in direct) {
    return direct as HttpClientResponse.HttpClientResponse
  }
  const reason = (error as { reason?: unknown }).reason
  if (typeof reason === "object" && reason !== null) {
    const nested = (reason as { response?: unknown }).response
    if (typeof nested === "object" && nested !== null && "status" in nested) {
      return nested as HttpClientResponse.HttpClientResponse
    }
  }
  return undefined
}

const toExaError = (error: unknown, status: number | undefined, body: string | undefined): ExaError => {
  const detail = body && body.trim() ? ` — ${body.trim().slice(0, 600)}` : ""
  return new ExaError({
    message: `exa request failed: ${messageOf(error)}${detail}`,
    status,
    retryable: status !== undefined && (status >= 500 || status === 429),
    cause: error
  })
}

const failExa = (error: unknown): Effect.Effect<never, ExaError> => {
  const response = errorResponse(error)
  if (response === undefined) return Effect.fail(toExaError(error, undefined, undefined))
  return response.text.pipe(
    Effect.catch(() => Effect.succeed("")),
    Effect.flatMap((body) => Effect.fail(toExaError(error, response.status, body)))
  )
}

const buildContents = (content: ContentOptions | undefined, defaultChars: number): Record<string, unknown> => {
  const out: Record<string, unknown> = {}
  if (content?.text !== false) {
    out.text = { maxCharacters: content?.textMaxCharacters ?? defaultChars }
  }
  if (content?.highlights) out.highlights = true
  if (content?.summary || content?.summaryQuery) {
    out.summary = content.summaryQuery ? { query: content.summaryQuery } : true
  }
  if (content?.livecrawl) out.livecrawl = content.livecrawl
  if (content?.subpages) out.subpages = content.subpages
  return out
}

const omitEmpty = (
  entries: Record<string, unknown>
): Record<string, unknown> => {
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(entries)) {
    if (value === undefined) continue
    if (Array.isArray(value) && value.length === 0) continue
    out[key] = value
  }
  return out
}

export class Exa extends Context.Service<Exa, {
  search(params: SearchParams): Effect.Effect<SearchResponse, ExaError>
  deepSearch(params: DeepSearchParams): Effect.Effect<DeepSearchResponse, ExaError>
  getContents(params: ContentsParams): Effect.Effect<ContentsResponse, ExaError>
  findSimilar(params: FindSimilarParams): Effect.Effect<SearchResponse, ExaError>
  answer(params: AnswerParams): Effect.Effect<AnswerResponse, ExaError>
  agent(params: AgentParams): Effect.Effect<AgentRun, ExaError | ExaTimeoutError>
  research(params: ResearchParams): Effect.Effect<ResearchTask, ExaError | ExaTimeoutError>
}>()("pi-exa/Exa") {
  static layer = Layer.effect(
    Exa,
    Effect.gen(function* () {
      const config = yield* AppConfig
      const apiKey = yield* requireApiKey(config)
      const settings = config.settings
      const { baseUrl, requestTimeoutMs, retryTimes } = settings.client

      const client = (yield* HttpClient.HttpClient).pipe(
        HttpClient.mapRequest(
          flow(
            HttpClientRequest.prependUrl(baseUrl),
            HttpClientRequest.setHeader("x-api-key", Redacted.value(apiKey)),
            HttpClientRequest.acceptJson
          )
        ),
        HttpClient.filterStatusOk,
        HttpClient.transformResponse(Effect.timeout(requestTimeoutMs)),
        HttpClient.retryTransient({ schedule: retrySchedule, times: retryTimes })
      )

      const postJson = <S extends Schema.Top>(
        endpoint: string,
        body: Record<string, unknown>,
        schema: S
      ): Effect.Effect<S["Type"], ExaError, S["DecodingServices"]> =>
        HttpClientRequest.post(endpoint).pipe(
          HttpClientRequest.bodyJsonUnsafe(body),
          client.execute,
          Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
          Effect.catch(failExa)
        )

      const getJson = <S extends Schema.Top>(
        endpoint: string,
        schema: S
      ): Effect.Effect<S["Type"], ExaError, S["DecodingServices"]> =>
        HttpClientRequest.get(endpoint).pipe(
          client.execute,
          Effect.flatMap(HttpClientResponse.schemaBodyJson(schema)),
          Effect.catch(failExa)
        )

      const search = (params: SearchParams): Effect.Effect<SearchResponse, ExaError> =>
        postJson(
          "/search",
          omitEmpty({
            query: params.query,
            type: params.type ?? settings.search.type,
            numResults: params.numResults ?? settings.search.numResults,
            category: params.category,
            includeDomains: params.includeDomains,
            excludeDomains: params.excludeDomains,
            startPublishedDate: params.startPublishedDate,
            endPublishedDate: params.endPublishedDate,
            includeText: params.includeText,
            excludeText: params.excludeText,
            contents: buildContents(params.content, settings.search.textMaxCharacters)
          }),
          SearchResponse
        )

      const deepSearch = (params: DeepSearchParams): Effect.Effect<DeepSearchResponse, ExaError> =>
        postJson(
          "/search",
          omitEmpty({
            query: params.query,
            type: params.type ?? "deep",
            numResults: params.numResults ?? settings.search.numResults,
            additionalQueries: params.additionalQueries,
            systemPrompt: params.systemPrompt,
            outputSchema: params.outputSchema,
            contents: { highlights: { maxCharacters: params.highlightMaxCharacters ?? 4_000 } }
          }),
          DeepSearchResponse
        )

      const getContents = (params: ContentsParams): Effect.Effect<ContentsResponse, ExaError> =>
        postJson(
          "/contents",
          omitEmpty({
            urls: params.urls,
            ...buildContents(params.content, settings.search.contentsMaxCharacters)
          }),
          ContentsResponse
        )

      const findSimilar = (params: FindSimilarParams): Effect.Effect<SearchResponse, ExaError> =>
        postJson(
          "/findSimilar",
          omitEmpty({
            url: params.url,
            numResults: params.numResults ?? settings.search.numResults,
            excludeSourceDomain: params.excludeSourceDomain,
            includeDomains: params.includeDomains,
            excludeDomains: params.excludeDomains,
            contents: buildContents(params.content, settings.search.textMaxCharacters)
          }),
          SearchResponse
        )

      const answer = (params: AnswerParams): Effect.Effect<AnswerResponse, ExaError> =>
        postJson("/answer", { query: params.query, text: params.text ?? false }, AnswerResponse)

      const agentMaxAttempts = Math.max(
        1,
        Math.ceil(settings.agent.pollTimeoutMs / settings.agent.pollIntervalMs)
      )
      const researchMaxAttempts = Math.max(
        1,
        Math.ceil(settings.research.pollTimeoutMs / settings.research.pollIntervalMs)
      )

      const pollAgent = (
        id: string,
        attempt: number
      ): Effect.Effect<AgentRun, ExaError | ExaTimeoutError> =>
        getJson(`/agent/runs/${id}`, AgentRun).pipe(
          Effect.flatMap((run) =>
            AGENT_TERMINAL.has(run.status)
              ? Effect.succeed(run)
              : attempt >= agentMaxAttempts
                ? Effect.fail(
                    new ExaTimeoutError({
                      message: `agent run did not finish within ${Math.round(settings.agent.pollTimeoutMs / 1000)}s`,
                      runId: id,
                      status: run.status
                    })
                  )
                : Effect.sleep(settings.agent.pollIntervalMs).pipe(
                    Effect.flatMap(() => pollAgent(id, attempt + 1))
                  )
          )
        )

      const agent = (params: AgentParams): Effect.Effect<AgentRun, ExaError | ExaTimeoutError> =>
        postJson(
          "/agent/runs",
          omitEmpty({
            query: params.query,
            effort: params.effort ?? settings.agent.effort,
            systemPrompt: params.instructions,
            outputSchema: params.outputSchema,
            input: params.data && params.data.length > 0 ? { data: params.data } : undefined,
            previousRunId: params.previousRunId
          }),
          AgentRun
        ).pipe(
          Effect.flatMap((run) =>
            AGENT_TERMINAL.has(run.status) ? Effect.succeed(run) : pollAgent(run.id, 0)
          )
        )

      const pollResearch = (
        id: string,
        attempt: number
      ): Effect.Effect<ResearchTask, ExaError | ExaTimeoutError> =>
        getJson(`/research/v1/${id}`, ResearchTask).pipe(
          Effect.flatMap((task) =>
            RESEARCH_TERMINAL.has(task.status)
              ? Effect.succeed(task)
              : attempt >= researchMaxAttempts
                ? Effect.fail(
                    new ExaTimeoutError({
                      message: `research did not finish within ${Math.round(settings.research.pollTimeoutMs / 1000)}s`,
                      runId: id,
                      status: task.status
                    })
                  )
                : Effect.sleep(settings.research.pollIntervalMs).pipe(
                    Effect.flatMap(() => pollResearch(id, attempt + 1))
                  )
          )
        )

      const research = (params: ResearchParams): Effect.Effect<ResearchTask, ExaError | ExaTimeoutError> =>
        postJson(
          "/research/v1",
          omitEmpty({
            model: params.model ?? settings.research.model,
            instructions: params.instructions,
            outputSchema: params.outputSchema
          }),
          ResearchTask
        ).pipe(
          Effect.flatMap((task) => {
            const id = task.researchId ?? task.id
            if (id === undefined) {
              return Effect.fail(
                new ExaError({ message: "exa research response did not include a research id" })
              )
            }
            return RESEARCH_TERMINAL.has(task.status) ? Effect.succeed(task) : pollResearch(id, 0)
          })
        )

      return Exa.of({ search, deepSearch, getContents, findSimilar, answer, agent, research })
    })
  ).pipe(Layer.provide(FetchHttpClient.layer))
}
