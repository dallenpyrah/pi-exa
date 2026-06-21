import { Context, Effect, FileSystem, Layer, Option, Path, Redacted } from "effect"
import { homedir } from "node:os"
import { ConfigError } from "../domain/errors.ts"
import {
  type AgentEffort,
  defaultSettings,
  mergeSettings,
  type ResearchModel,
  type Settings,
  type SettingsOverride
} from "./defaults.ts"

export interface RuntimeConfig {
  readonly root: string
  readonly trusted: boolean
  readonly agentDir: string
  readonly apiKey: Option.Option<Redacted.Redacted<string>>
  readonly settings: Settings
  readonly missingRequired: ReadonlyArray<string>
}

export interface AppConfigInput {
  readonly root: string
  readonly trusted: boolean
}

export class AppConfig extends Context.Service<AppConfig, RuntimeConfig>()("pi-exa/AppConfig") {
  static layer = (input: AppConfigInput) => Layer.effect(AppConfig, build(input))
}

export const requireApiKey = (
  config: RuntimeConfig
): Effect.Effect<Redacted.Redacted<string>, ConfigError> =>
  Option.match(config.apiKey, {
    onNone: () => Effect.fail(new ConfigError({ message: "EXA_API_KEY is required but not set" })),
    onSome: (value) => Effect.succeed(value)
  })

const agentDir = (): string => process.env.PI_CODING_AGENT_DIR ?? `${homedir()}/.pi/agent`

const KNOWN_EFFORTS: ReadonlyArray<AgentEffort> = ["minimal", "low", "medium", "high", "xhigh", "auto"]
const KNOWN_MODELS: ReadonlyArray<ResearchModel> = ["exa-research-fast", "exa-research", "exa-research-pro"]

const build = (input: AppConfigInput) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem
    const path = yield* Path.Path
    const root = path.resolve(input.root)
    const dir = agentDir()

    const fileEnv = yield* readEnvFile(fs, path.join(dir, "pi-exa.env"))
    const envValue = (key: string): string | undefined => {
      const fromFile = fileEnv[key]
      if (fromFile !== undefined && fromFile.length > 0) return fromFile
      const fromProc = process.env[key]
      return fromProc !== undefined && fromProc.length > 0 ? fromProc : undefined
    }

    const rawKey = envValue("EXA_API_KEY")
    const apiKey =
      rawKey === undefined ? Option.none() : Option.some(Redacted.make(rawKey))

    const globalOverride = yield* readJsonConfig(fs, path.join(dir, "pi-exa.json"))
    const projectOverride = input.trusted
      ? yield* readJsonConfig(fs, path.join(root, ".pi", "pi-exa.json"))
      : Option.none<SettingsOverride>()

    const settings = applyEnvOverrides(
      mergeSettings(
        mergeSettings(defaultSettings, Option.getOrUndefined(globalOverride)),
        Option.getOrUndefined(projectOverride)
      ),
      envValue
    )

    const missingRequired: Array<string> = []
    if (Option.isNone(apiKey)) missingRequired.push("EXA_API_KEY")

    return AppConfig.of({
      root,
      trusted: input.trusted,
      agentDir: dir,
      apiKey,
      settings,
      missingRequired
    })
  })

const applyEnvOverrides = (
  settings: Settings,
  envValue: (key: string) => string | undefined
): Settings => {
  const baseUrl = envValue("EXA_BASE_URL") ?? settings.client.baseUrl
  const effortRaw = envValue("EXA_DEFAULT_EFFORT")
  const effort = isEffort(effortRaw) ? effortRaw : settings.agent.effort
  const modelRaw = envValue("EXA_RESEARCH_MODEL")
  const model = isModel(modelRaw) ? modelRaw : settings.research.model
  return {
    ...settings,
    client: { ...settings.client, baseUrl },
    agent: { ...settings.agent, effort },
    research: { ...settings.research, model }
  }
}

const isEffort = (value: string | undefined): value is AgentEffort =>
  value !== undefined && (KNOWN_EFFORTS as ReadonlyArray<string>).includes(value)

const isModel = (value: string | undefined): value is ResearchModel =>
  value !== undefined && (KNOWN_MODELS as ReadonlyArray<string>).includes(value)

const readJsonConfig = (
  fs: FileSystem.FileSystem,
  file: string
): Effect.Effect<Option.Option<SettingsOverride>> =>
  fs.readFileString(file).pipe(
    Effect.map((text) => Option.some(JSON.parse(text) as SettingsOverride)),
    Effect.catch(() => Effect.succeed(Option.none<SettingsOverride>()))
  )

const readEnvFile = (
  fs: FileSystem.FileSystem,
  file: string
): Effect.Effect<Record<string, string>> =>
  fs.readFileString(file).pipe(
    Effect.map((text) => {
      const out: Record<string, string> = {}
      for (const line of text.split(/\r?\n/)) {
        const trimmed = line.trim()
        if (!trimmed || trimmed.startsWith("#")) continue
        const equals = trimmed.indexOf("=")
        if (equals <= 0) continue
        const key = trimmed.slice(0, equals).trim()
        if (!/^[A-Z0-9_]+$/.test(key)) continue
        out[key] = unquote(trimmed.slice(equals + 1).trim())
      }
      return out
    }),
    Effect.catch(() => Effect.succeed({} as Record<string, string>))
  )

const unquote = (value: string): string =>
  (value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))
    ? value.slice(1, -1)
    : value
