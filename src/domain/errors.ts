import { Schema } from "effect"

export class ConfigError extends Schema.TaggedErrorClass<ConfigError>()("ConfigError", {
  message: Schema.String,
  cause: Schema.optional(Schema.Defect())
}) {}

export class ExaError extends Schema.TaggedErrorClass<ExaError>()("ExaError", {
  message: Schema.String,
  status: Schema.optional(Schema.Number),
  retryable: Schema.optional(Schema.Boolean),
  cause: Schema.optional(Schema.Defect())
}) {}

export class ExaTimeoutError extends Schema.TaggedErrorClass<ExaTimeoutError>()("ExaTimeoutError", {
  message: Schema.String,
  runId: Schema.String,
  status: Schema.String
}) {}

export type PiExaError = ConfigError | ExaError | ExaTimeoutError
