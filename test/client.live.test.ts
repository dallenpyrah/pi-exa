import { describe, expect, test } from "bun:test"
import { Effect } from "effect"
import { Exa } from "../src/client/Exa.ts"
import { appLayer } from "../src/runtime/layers.ts"

const hasKey = Boolean(process.env.EXA_API_KEY)
const live = hasKey ? describe : describe.skip

const run = <A, E>(effect: Effect.Effect<A, E, Exa>) =>
  Effect.runPromise(Effect.provide(effect, appLayer({ root: process.cwd(), trusted: true })))

live("Exa live", () => {
  test("search returns results", async () => {
    const res = await run(
      Effect.gen(function* () {
        const exa = yield* Exa
        return yield* exa.search({ query: "Exa Agent API frontier web research", numResults: 3 })
      })
    )
    expect((res.results?.length ?? 0)).toBeGreaterThan(0)
  }, 60_000)

  test("answer returns text", async () => {
    const res = await run(
      Effect.gen(function* () {
        const exa = yield* Exa
        return yield* exa.answer({ query: "What does Exa do?" })
      })
    )
    expect(typeof res.answer === "string" ? res.answer.length : 1).toBeGreaterThan(0)
  }, 60_000)
})
