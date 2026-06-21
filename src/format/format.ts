import type {
  AgentRun,
  AnswerResponse,
  ContentsResponse,
  DeepSearchResponse,
  ExaResult,
  ResearchTask,
  SearchResponse
} from "../client/schema.ts"

const SNIPPET_CHARS = 600

export const clampBytes = (text: string, maxBytes: number): string => {
  const buf = Buffer.from(text, "utf8")
  if (buf.length <= maxBytes) return text
  const head = buf.subarray(0, maxBytes).toString("utf8").replace(/�+$/, "")
  return `${head.trimEnd()}\n… [truncated to ${maxBytes} bytes]`
}

const collapse = (text: string): string => text.replace(/\s+/g, " ").trim()

const snippetOf = (result: ExaResult): string | undefined => {
  if (result.summary && result.summary.trim()) return collapse(result.summary)
  if (result.highlights && result.highlights.length > 0) return collapse(result.highlights.join(" … "))
  if (result.text && result.text.trim()) return collapse(result.text).slice(0, SNIPPET_CHARS)
  return undefined
}

const metaLine = (result: ExaResult): string | undefined => {
  const parts: Array<string> = []
  if (result.publishedDate) parts.push(result.publishedDate.slice(0, 10))
  if (result.author) parts.push(result.author)
  if (typeof result.score === "number") parts.push(`score ${result.score.toFixed(2)}`)
  return parts.length > 0 ? parts.join(" · ") : undefined
}

const formatResult = (result: ExaResult, index: number): string => {
  const lines = [`[${index + 1}] ${result.title ?? result.url ?? "(untitled)"}`]
  if (result.url) lines.push(`    ${result.url}`)
  const meta = metaLine(result)
  if (meta) lines.push(`    ${meta}`)
  const snippet = snippetOf(result)
  if (snippet) lines.push(`    ${snippet}`)
  return lines.join("\n")
}

const formatResults = (results: ReadonlyArray<ExaResult>, empty: string): string =>
  results.length === 0 ? empty : results.map(formatResult).join("\n\n")

const costLine = (total: number | undefined): string | undefined =>
  typeof total === "number" ? `Cost: $${total.toFixed(4)}` : undefined

const stringify = (value: unknown): string => {
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

export const formatSearch = (response: SearchResponse, maxBytes: number): string => {
  const header = response.resolvedSearchType
    ? `Exa search (${response.resolvedSearchType}) — ${response.results?.length ?? 0} results`
    : `Exa search — ${response.results?.length ?? 0} results`
  const body = formatResults(response.results ?? [], "No results.")
  return clampBytes(`${header}\n\n${body}`, maxBytes)
}

export const formatContents = (response: ContentsResponse, maxBytes: number): string => {
  const body = formatResults(response.results ?? [], "No content returned for those URLs.")
  return clampBytes(body, maxBytes)
}

export const formatDeepSearch = (response: DeepSearchResponse, maxBytes: number): string => {
  const content = response.output?.content
  const answer =
    content === undefined || content === null
      ? ""
      : typeof content === "string"
        ? content.trim()
        : stringify(content)
  const grounding = (response.output?.grounding ?? []).flatMap((entry) =>
    (entry.citations ?? []).map((c) => {
      const field = entry.field ? `${entry.field}: ` : ""
      const title = c.title ? ` (${c.title})` : ""
      return `- ${field}${c.url ?? ""}${title}`
    })
  )
  const sources = grounding.length > 0 ? `\n\nSources:\n${grounding.join("\n")}` : ""
  const results = response.results ?? []
  const resultsBlock = results.length > 0 ? `\n\nResults:\n${formatResults(results, "")}` : ""
  const head = answer || "(no synthesized answer)"
  return clampBytes(`${head}${sources}${resultsBlock}`, maxBytes)
}

export const formatFindSimilar = (response: SearchResponse, maxBytes: number): string => {
  const body = formatResults(response.results ?? [], "No similar pages found.")
  return clampBytes(`Exa find-similar — ${response.results?.length ?? 0} results\n\n${body}`, maxBytes)
}

export const formatAnswer = (response: AnswerResponse, maxBytes: number): string => {
  const answer =
    typeof response.answer === "string" ? response.answer.trim() : stringify(response.answer)
  const citations = response.citations ?? []
  const sources =
    citations.length === 0
      ? ""
      : `\n\nSources:\n${citations
          .map((c, i) => `[${i + 1}] ${c.title ?? c.url ?? "(untitled)"}${c.url ? ` — ${c.url}` : ""}`)
          .join("\n")}`
  return clampBytes(`${answer || "No answer returned."}${sources}`, maxBytes)
}

const groundingLines = (run: AgentRun): string => {
  const grounding = run.output?.grounding ?? []
  if (grounding.length === 0) return ""
  const lines = grounding.flatMap((entry) =>
    (entry.citations ?? []).map((c) => {
      const field = entry.field ? `${entry.field}: ` : ""
      const confidence = entry.confidence ? ` [${entry.confidence}]` : ""
      const title = c.title ? ` (${c.title})` : ""
      return `- ${field}${c.url ?? ""}${title}${confidence}`
    })
  )
  return lines.length > 0 ? `\n\nSources:\n${lines.join("\n")}` : ""
}

export const formatAgent = (run: AgentRun, maxBytes: number): string => {
  if (run.status !== "completed") {
    return clampBytes(
      `Exa agent run ${run.id} ended with status "${run.status}"${run.stopReason ? ` (${run.stopReason})` : ""}.`,
      maxBytes
    )
  }
  const output = run.output
  const structured = output?.structured
  const main =
    structured !== undefined && structured !== null
      ? stringify(structured)
      : (output?.text ?? "").trim() || "(empty agent output)"
  const footerParts = [costLine(run.costDollars?.total)]
  if (run.stopReason) footerParts.push(`stopReason: ${run.stopReason}`)
  const footer = footerParts.filter(Boolean).join(" · ")
  return clampBytes(`${main}${groundingLines(run)}${footer ? `\n\n${footer}` : ""}`, maxBytes)
}

export const formatResearch = (task: ResearchTask, maxBytes: number): string => {
  if (task.status !== "completed") {
    return clampBytes(`Exa research ended with status "${task.status}".`, maxBytes)
  }
  const output = task.output
  const parsed = output?.parsed
  const main =
    parsed !== undefined && parsed !== null
      ? stringify(parsed)
      : (output?.content ?? "").trim() || "(empty research output)"
  const citations = task.citations ?? []
  const sources =
    citations.length === 0
      ? ""
      : `\n\nSources:\n${citations
          .map((c, i) => `[${i + 1}] ${c.title ?? c.url ?? "(untitled)"}${c.url ? ` — ${c.url}` : ""}`)
          .join("\n")}`
  const cost = costLine(task.costDollars?.total)
  return clampBytes(`${main}${sources}${cost ? `\n\n${cost}` : ""}`, maxBytes)
}
