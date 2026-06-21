---
name: exa
description: >-
  Research the live web with Exa. Use when the agent needs current external information, sourced
  answers, deep multi-source research, list-building, or entity enrichment that the local repo and
  built-in tools cannot provide. Ten tools: exa_agent (frontier web-research agent), exa_search
  (semantic web search + clean content), exa_deep_search (multi-angle search that synthesizes a cited
  answer), exa_answer (direct sourced answer), exa_get_contents (clean content for known URLs),
  exa_find_similar (neural "more like this"), exa_code_context (code examples and library docs),
  exa_company_research (company info and news), exa_people_search (people and profiles), and
  exa_research (deep async multi-source report).
---

# Exa Web Research

These tools reach the live web through Exa. Reach for them when the answer is not in this repo and
needs current, external, or cited information.

## Pick the right tool

- Open-ended research, building a list of entities, or enriching rows of data → `exa_agent`. It
  plans, fans out subagents, searches and reads the web, and returns a finished, cited result. Set
  `outputSchema` for structured JSON, `data` to enrich your own rows, `effort` to trade cost for
  quality, `previousRunId` to refine a prior run.
- One semantic search with clean page content in a single call → `exa_search`. Describe the ideal
  page, not keywords. Use `category` (people, company, news, research paper, github, pdf, personal
  site, financial report) and domain/date filters to focus.
- A complex question needing several angles pulled together with a synthesized answer →
  `exa_deep_search`.
- A specific factual question where you want the answer, not links → `exa_answer`.
- You already have URLs and want their clean content/highlights/summary → `exa_get_contents`.
- "More like this page" → `exa_find_similar` with a URL.
- Code examples, API usage, or library docs → `exa_code_context`.
- Business info / news for a named company → `exa_company_research`.
- Find a person or their professional profile → `exa_people_search`.
- A thorough, multi-source written report on a hard question → `exa_research` (heavier and slower
  than search; choose `model` for depth).

## Patterns

1. Quick fact: `exa_answer({ query })`, or `exa_search({ query })` then read the top result.
2. Search then read: `exa_search({ query })` → pick a URL → `exa_get_contents({ urls: [url] })`.
3. List-building / enrichment: `exa_agent({ query, outputSchema, effort: "high" })`, or bring rows
   with `exa_agent({ query, data: [...] })`.
4. Deep dive: `exa_research({ instructions, model: "exa-research-pro" })`.

## Notes

Requires `EXA_API_KEY` (set in the environment or `~/.pi/agent/pi-exa.env`); if it is missing the
tools disable themselves and say so. `exa_agent` and `exa_research` submit a run and wait for it to
finish, so they can take from seconds to minutes depending on effort/model. Each tool's text output
is capped so a single call cannot flood the context.
