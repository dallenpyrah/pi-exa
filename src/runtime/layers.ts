import { Layer } from "effect"
import { NodeServices } from "@effect/platform-node"
import { AppConfig } from "../config/AppConfig.ts"
import { Exa } from "../client/Exa.ts"

export interface RuntimeInput {
  readonly root: string
  readonly trusted: boolean
}

export const configLayer = (input: RuntimeInput) =>
  AppConfig.layer(input).pipe(Layer.provide(NodeServices.layer))

export const appLayer = (input: RuntimeInput) =>
  Exa.layer.pipe(
    Layer.provideMerge(AppConfig.layer(input)),
    Layer.provide(NodeServices.layer)
  )

export type AppServices = Layer.Success<ReturnType<typeof appLayer>>
export type AppError = Layer.Error<ReturnType<typeof appLayer>>
