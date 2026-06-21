import { Schema } from "effect"
import type { AgentEffort, ResearchModel, SearchType } from "../config/defaults.ts"

export type ExaCategory =
  | "company"
  | "research paper"
  | "news"
  | "pdf"
  | "github"
  | "personal site"
  | "people"
  | "financial report"

export type Livecrawl = "never" | "fallback" | "always" | "preferred" | "auto"

export interface ContentOptions {
  readonly text?: boolean
  readonly textMaxCharacters?: number
  readonly highlights?: boolean
  readonly summary?: boolean
  readonly summaryQuery?: string
  readonly livecrawl?: Livecrawl
  readonly subpages?: number
}

export interface SearchParams {
  readonly query: string
  readonly numResults?: number
  readonly type?: SearchType
  readonly category?: ExaCategory
  readonly includeDomains?: ReadonlyArray<string>
  readonly excludeDomains?: ReadonlyArray<string>
  readonly startPublishedDate?: string
  readonly endPublishedDate?: string
  readonly includeText?: ReadonlyArray<string>
  readonly excludeText?: ReadonlyArray<string>
  readonly content?: ContentOptions
}

export interface ContentsParams {
  readonly urls: ReadonlyArray<string>
  readonly content?: ContentOptions
}

export interface FindSimilarParams {
  readonly url: string
  readonly numResults?: number
  readonly includeDomains?: ReadonlyArray<string>
  readonly excludeDomains?: ReadonlyArray<string>
  readonly excludeSourceDomain?: boolean
  readonly content?: ContentOptions
}

export interface AnswerParams {
  readonly query: string
  readonly text?: boolean
}

export type DeepSearchType = "deep" | "deep-reasoning"

export interface DeepSearchParams {
  readonly query: string
  readonly type?: DeepSearchType
  readonly numResults?: number
  readonly additionalQueries?: ReadonlyArray<string>
  readonly systemPrompt?: string
  readonly outputSchema?: unknown
  readonly highlightMaxCharacters?: number
}

export interface AgentParams {
  readonly query: string
  readonly instructions?: string
  readonly effort?: AgentEffort
  readonly outputSchema?: unknown
  readonly data?: ReadonlyArray<unknown>
  readonly previousRunId?: string
}

export interface ResearchParams {
  readonly instructions: string
  readonly model?: ResearchModel
  readonly outputSchema?: unknown
}

const optStr = Schema.optional(Schema.String)
const optNullStr = Schema.optional(Schema.NullOr(Schema.String))
const optNum = Schema.optional(Schema.Number)

export const CostDollars = Schema.Struct({ total: optNum })

export const ExaResult = Schema.Struct({
  title: optNullStr,
  url: optStr,
  publishedDate: optStr,
  author: optNullStr,
  text: optStr,
  summary: optStr,
  highlights: Schema.optional(Schema.Array(Schema.String)),
  score: optNum
})
export type ExaResult = typeof ExaResult.Type

export class SearchResponse extends Schema.Class<SearchResponse>("SearchResponse")({
  requestId: optStr,
  resolvedSearchType: optStr,
  results: Schema.optional(Schema.Array(ExaResult)),
  costDollars: Schema.optional(CostDollars)
}) {}

export class ContentsResponse extends Schema.Class<ContentsResponse>("ContentsResponse")({
  results: Schema.optional(Schema.Array(ExaResult)),
  costDollars: Schema.optional(CostDollars)
}) {}

const OutputGrounding = Schema.Struct({
  field: optStr,
  confidence: optNullStr,
  citations: Schema.optional(Schema.Array(Schema.Struct({ url: optStr, title: optNullStr })))
})

export class DeepSearchResponse extends Schema.Class<DeepSearchResponse>("DeepSearchResponse")({
  resolvedSearchType: optStr,
  output: Schema.optional(
    Schema.NullOr(
      Schema.Struct({
        content: Schema.optional(Schema.Unknown),
        grounding: Schema.optional(Schema.NullOr(Schema.Array(OutputGrounding)))
      })
    )
  ),
  results: Schema.optional(Schema.Array(ExaResult)),
  costDollars: Schema.optional(CostDollars)
}) {}

export class AnswerResponse extends Schema.Class<AnswerResponse>("AnswerResponse")({
  answer: Schema.optional(Schema.Unknown),
  citations: Schema.optional(Schema.Array(ExaResult)),
  costDollars: Schema.optional(CostDollars)
}) {}

const Grounding = Schema.Struct({
  field: optStr,
  confidence: optNullStr,
  citations: Schema.optional(
    Schema.Array(Schema.Struct({ url: optStr, title: optNullStr }))
  )
})

const AgentOutput = Schema.Struct({
  text: optNullStr,
  structured: Schema.optional(Schema.Unknown),
  grounding: Schema.optional(Schema.NullOr(Schema.Array(Grounding)))
})

export class AgentRun extends Schema.Class<AgentRun>("AgentRun")({
  id: Schema.String,
  status: Schema.String,
  stopReason: optNullStr,
  output: Schema.optional(Schema.NullOr(AgentOutput)),
  usage: Schema.optional(Schema.Unknown),
  costDollars: Schema.optional(CostDollars)
}) {}

const ResearchOutput = Schema.Struct({
  content: optStr,
  parsed: Schema.optional(Schema.Unknown)
})

export class ResearchTask extends Schema.Class<ResearchTask>("ResearchTask")({
  researchId: optStr,
  id: optStr,
  status: Schema.String,
  model: optStr,
  output: Schema.optional(Schema.NullOr(ResearchOutput)),
  citations: Schema.optional(
    Schema.Array(Schema.Struct({ url: optStr, title: optNullStr }))
  ),
  costDollars: Schema.optional(CostDollars)
}) {}
