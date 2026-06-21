import { describe, expect, test } from "bun:test"
import { AgentRun, AnswerResponse, DeepSearchResponse, ResearchTask, SearchResponse } from "../src/client/schema.ts"
import {
  clampBytes,
  formatAgent,
  formatAnswer,
  formatDeepSearch,
  formatResearch,
  formatSearch
} from "../src/format/format.ts"

describe("clampBytes", () => {
  test("returns text unchanged under the budget", () => {
    expect(clampBytes("hello", 100)).toBe("hello")
  })
  test("truncates over the budget and marks it", () => {
    const out = clampBytes("x".repeat(500), 50)
    expect(out.length).toBeLessThan(500)
    expect(out).toContain("[truncated to 50 bytes]")
  })
})

describe("formatSearch", () => {
  test("renders ranked results with title, url, and a snippet", () => {
    const res = new SearchResponse({
      resolvedSearchType: "auto",
      results: [
        { title: "Exa Agent", url: "https://exa.ai/agent", text: "frontier   web research", score: 0.91 }
      ],
      costDollars: { total: 0.1 }
    })
    const text = formatSearch(res, 24_000)
    expect(text).toContain("Exa search (auto) — 1 results")
    expect(text).toContain("[1] Exa Agent")
    expect(text).toContain("https://exa.ai/agent")
    expect(text).toContain("frontier web research")
  })
  test("prefers summary over text when present", () => {
    const res = new SearchResponse({
      results: [{ title: "T", url: "https://x", text: "body", summary: "the summary" }]
    })
    expect(formatSearch(res, 24_000)).toContain("the summary")
  })
})

describe("formatDeepSearch", () => {
  test("renders the synthesized answer, grounding, and results", () => {
    const res = new DeepSearchResponse({
      output: {
        content: "Synthesized answer.",
        grounding: [{ field: "claim", citations: [{ url: "https://g.com", title: "G" }] }]
      },
      results: [{ title: "R", url: "https://r.com" }]
    })
    const text = formatDeepSearch(res, 24_000)
    expect(text).toContain("Synthesized answer.")
    expect(text).toContain("Sources:")
    expect(text).toContain("claim: https://g.com (G)")
    expect(text).toContain("Results:")
    expect(text).toContain("[1] R")
  })
  test("stringifies object content", () => {
    const res = new DeepSearchResponse({ output: { content: { name: "Exa" } } })
    expect(formatDeepSearch(res, 24_000)).toContain('"name": "Exa"')
  })
})

describe("formatAnswer", () => {
  test("renders the answer plus numbered sources", () => {
    const res = new AnswerResponse({
      answer: "Exa was founded by Will Bryk and Jeffrey Wang.",
      citations: [{ title: "About Exa", url: "https://exa.ai/about" }]
    })
    const text = formatAnswer(res, 24_000)
    expect(text).toContain("Will Bryk")
    expect(text).toContain("Sources:")
    expect(text).toContain("[1] About Exa — https://exa.ai/about")
  })
})

describe("formatAgent", () => {
  test("renders completed text output with grounding and cost", () => {
    const run = new AgentRun({
      id: "run_1",
      status: "completed",
      stopReason: "schema_satisfied",
      output: {
        text: "Answer body.",
        grounding: [{ field: "ceo", confidence: "high", citations: [{ url: "https://a.com", title: "A" }] }]
      },
      costDollars: { total: 0.5 }
    })
    const text = formatAgent(run, 24_000)
    expect(text).toContain("Answer body.")
    expect(text).toContain("Sources:")
    expect(text).toContain("ceo: https://a.com (A) [high]")
    expect(text).toContain("Cost: $0.5000")
    expect(text).toContain("stopReason: schema_satisfied")
  })
  test("prefers structured output as JSON", () => {
    const run = new AgentRun({
      id: "run_2",
      status: "completed",
      output: { text: "ignored", structured: { name: "Exa", employees: 50 } }
    })
    const text = formatAgent(run, 24_000)
    expect(text).toContain('"name": "Exa"')
    expect(text).toContain('"employees": 50')
  })
  test("reports a non-completed run", () => {
    const run = new AgentRun({ id: "run_3", status: "failed" })
    expect(formatAgent(run, 24_000)).toContain('status "failed"')
  })
})

describe("formatResearch", () => {
  test("renders completed content and citations", () => {
    const task = new ResearchTask({
      status: "completed",
      output: { content: "Research report." },
      citations: [{ url: "https://src.com", title: "Src" }],
      costDollars: { total: 0.25 }
    })
    const text = formatResearch(task, 24_000)
    expect(text).toContain("Research report.")
    expect(text).toContain("[1] Src — https://src.com")
    expect(text).toContain("Cost: $0.2500")
  })
})
