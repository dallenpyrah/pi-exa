export interface ToolMeta {
  readonly name: string
  readonly label: string
  readonly description: string
  readonly promptSnippet: string
}

export const exaAgentTool: ToolMeta = {
  name: "exa_agent",
  label: "Exa Agent",
  description:
    "Run Exa's frontier web-research AGENT on a task and get back a synthesized, web-grounded, cited answer. " +
    "The agent plans, fans out subagents across domains, searches and reads the live web, and returns a finished result — " +
    "so prefer it over many manual exa_search + exa_get_contents round-trips for anything open-ended.\n\n" +
    "Best for: deep research, list-building (tens/hundreds of entities), and entity enrichment.\n" +
    "Options (all optional except query):\n" +
    "- query: the research task in natural language (required).\n" +
    "- instructions: a system prompt to steer sources, style, or constraints.\n" +
    "- effort: cost/quality knob — minimal | low | medium | high | xhigh | auto (default auto, scales compute to the task).\n" +
    "- outputSchema: a JSON Schema object; when set, the agent returns structured JSON matching it (great for tables/enrichment).\n" +
    "- data: rows (array of objects) to enrich — bring your own list and the agent fills in fields per row.\n" +
    "- previousRunId: continue/refine a prior run.\n" +
    "Runs synchronously from your side: this tool submits the run and waits until it finishes.",
  promptSnippet:
    "Frontier web-research agent: deep research, list-building, enrichment (query, effort, outputSchema, data) — use for open-ended web tasks"
}

export const exaSearchTool: ToolMeta = {
  name: "exa_search",
  label: "Exa Search",
  description:
    "Search the LIVE web by meaning and get clean, ready-to-use page content in one call. " +
    "Best for current information, news, facts, companies, people, papers, or code/docs across the web.\n\n" +
    "Query tip: describe the ideal page, not keywords ('blog post comparing React and Vue performance', not 'React vs Vue').\n" +
    "Options (all optional except query):\n" +
    "- numResults (default 8), type ('auto' recommended | 'fast' | 'keyword' | 'neural' | 'hybrid').\n" +
    "- category: focus results — company | people | news | research paper | pdf | github | personal site | financial report. " +
    "(Use category:people or category:company for LinkedIn-style profile/company lookups.)\n" +
    "- includeDomains / excludeDomains, startPublishedDate / endPublishedDate (YYYY-MM-DD), includeText / excludeText.\n" +
    "- content: { text, textMaxCharacters, highlights, summary, summaryQuery, livecrawl, subpages } to control what content comes back.\n" +
    "If highlights/text are insufficient, follow up with exa_get_contents on the best URLs.",
  promptSnippet:
    "Semantic live-web search + clean content in one call (category, domain/date filters) — use for current external info"
}

export const exaAnswerTool: ToolMeta = {
  name: "exa_answer",
  label: "Exa Answer",
  description:
    "Ask a question and get a single, direct, web-sourced answer with citations. " +
    "Best for a specific factual question where you want the answer, not a list of links. " +
    "Set text: true to also include the full source text behind the answer. " +
    "For open-ended or multi-step research, use exa_agent or exa_research instead.",
  promptSnippet: "Direct sourced answer to a factual question, with citations (query, text)"
}

export const exaGetContentsTool: ToolMeta = {
  name: "exa_get_contents",
  label: "Exa Get Contents",
  description:
    "Fetch clean, ready-to-use content for specific URLs you already have — text, highlights, and/or summary. " +
    "Use after exa_search/exa_answer when highlights are not enough and you want the full page, or to read any known URL. " +
    "Options: urls (required), and content: { text, textMaxCharacters, highlights, summary, summaryQuery, livecrawl, subpages }.",
  promptSnippet: "Get clean page content/highlights/summary for known URLs (urls, content options)"
}

export const exaFindSimilarTool: ToolMeta = {
  name: "exa_find_similar",
  label: "Exa Find Similar",
  description:
    "Given a URL, find semantically similar pages across the web (neural similarity, not keyword match). " +
    "Best for 'more like this' — competitors of a company page, related papers, similar articles. " +
    "Options: url (required), numResults, excludeSourceDomain, includeDomains / excludeDomains, content options.",
  promptSnippet: "Find pages similar to a URL (neural 'more like this')"
}

export const exaResearchTool: ToolMeta = {
  name: "exa_research",
  label: "Exa Research",
  description:
    "Run Exa's deep RESEARCH pipeline: an async, multi-source investigation that returns a thorough, cited report. " +
    "Heavier and slower than exa_search; use it for comprehensive multi-source synthesis on a hard question. " +
    "This tool submits the task and waits until it completes.\n\n" +
    "Options: instructions (the research brief, required), model ('exa-research-fast' fastest ~15s | 'exa-research' balanced | " +
    "'exa-research-pro' most comprehensive, minutes), outputSchema (JSON Schema for a structured report). " +
    "For agentic list-building/enrichment prefer exa_agent; for a quick lookup prefer exa_search.",
  promptSnippet: "Deep async multi-source research report with citations (instructions, model, outputSchema)"
}

export const ALL_TOOLS: ReadonlyArray<ToolMeta> = [
  exaAgentTool,
  exaSearchTool,
  exaAnswerTool,
  exaGetContentsTool,
  exaFindSimilarTool,
  exaResearchTool
]
