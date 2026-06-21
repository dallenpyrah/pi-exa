export type AgentEffort = "minimal" | "low" | "medium" | "high" | "xhigh" | "auto"

export type ResearchModel = "exa-research-fast" | "exa-research" | "exa-research-pro"

export type SearchType = "auto" | "fast" | "keyword" | "neural" | "hybrid"

export interface ClientConfig {
  readonly baseUrl: string
  readonly requestTimeoutMs: number
  readonly retryTimes: number
}

export interface AgentConfig {
  readonly effort: AgentEffort
  readonly pollIntervalMs: number
  readonly pollTimeoutMs: number
}

export interface ResearchConfig {
  readonly model: ResearchModel
  readonly pollIntervalMs: number
  readonly pollTimeoutMs: number
}

export interface SearchConfig {
  readonly numResults: number
  readonly type: SearchType
  readonly textMaxCharacters: number
  readonly contentsMaxCharacters: number
}

export interface Settings {
  readonly client: ClientConfig
  readonly agent: AgentConfig
  readonly research: ResearchConfig
  readonly search: SearchConfig
  readonly maxOutputBytes: number
}

export interface SettingsOverride {
  readonly client?: Partial<ClientConfig>
  readonly agent?: Partial<AgentConfig>
  readonly research?: Partial<ResearchConfig>
  readonly search?: Partial<SearchConfig>
  readonly maxOutputBytes?: number
}

export const defaultSettings: Settings = {
  client: {
    baseUrl: "https://api.exa.ai",
    requestTimeoutMs: 60_000,
    retryTimes: 3
  },
  agent: {
    effort: "auto",
    pollIntervalMs: 2_000,
    pollTimeoutMs: 600_000
  },
  research: {
    model: "exa-research-fast",
    pollIntervalMs: 2_500,
    pollTimeoutMs: 600_000
  },
  search: {
    numResults: 8,
    type: "auto",
    textMaxCharacters: 3_000,
    contentsMaxCharacters: 3_000
  },
  maxOutputBytes: 24_000
}

export const mergeSettings = (base: Settings, override: SettingsOverride | undefined): Settings => {
  if (override === undefined) return base
  return {
    client: { ...base.client, ...override.client },
    agent: { ...base.agent, ...override.agent },
    research: { ...base.research, ...override.research },
    search: { ...base.search, ...override.search },
    maxOutputBytes: override.maxOutputBytes ?? base.maxOutputBytes
  }
}
